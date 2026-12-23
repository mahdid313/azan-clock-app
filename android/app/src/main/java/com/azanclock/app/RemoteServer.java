package com.azanclock.app;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * A very small web server for the phone remote. It does three things:
 *
 * <pre>
 *   GET  /              the remote page and the files it needs
 *   GET  /api/state     what the clock is doing   (PIN required)
 *   POST /api/command   ask the clock to do something   (PIN required)
 * </pre>
 *
 * The PIN travels in a custom header, which other websites cannot make a
 * browser send here. This class has no Android code, so it is tested on a
 * normal Java machine (see RemoteServerTest).
 */
public class RemoteServer {

    /** Opens a file from the app's web folder; throws if it does not exist. */
    public interface Assets {
        InputStream open(String path) throws IOException;
    }

    /** Receives each accepted command, on a background thread. */
    public interface CommandListener {
        void onCommand(String json);
    }

    static final int MAX_HEADER = 16 * 1024;
    static final int MAX_BODY = 512 * 1024;
    static final int MAX_TRIES = 5;
    static final long LOCKOUT_MS = 60_000;
    private static final int PORTS_TO_TRY = 5;
    private static final int TIMEOUT_MS = 10_000;

    private final Assets assets;
    private final CommandListener listener;
    private final Map<String, Failures> failures = new LinkedHashMap<String, Failures>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Failures> eldest) {
            return size() > 256;
        }
    };

    private ServerSocket socket;
    private ExecutorService workers;
    private volatile byte[] pin = new byte[0];
    private volatile byte[] state;

    private static class Failures {
        int count;
        long lockedUntil;
    }

    private static class HttpError extends Exception {
        final int status;

        HttpError(int status) {
            super("HTTP " + status);
            this.status = status;
        }
    }

    public RemoteServer(Assets assets, CommandListener listener) {
        this.assets = assets;
        this.listener = listener;
    }

    /** Starts listening on the first free port from {@code port} up. Safe to call again. */
    public synchronized void start(int port, String newPin) throws IOException {
        setPin(newPin);
        if (isRunning()) return;
        IOException problem = null;
        for (int i = 0; i < PORTS_TO_TRY; i++) {
            ServerSocket candidate = new ServerSocket();
            try {
                candidate.setReuseAddress(true);
                candidate.bind(new InetSocketAddress(port == 0 ? 0 : port + i));
                socket = candidate;
                break;
            } catch (IOException e) {
                candidate.close();
                problem = e;
            }
        }
        if (socket == null) throw problem;
        workers = new ThreadPoolExecutor(0, 32, 30, TimeUnit.SECONDS, new SynchronousQueue<>(), task -> {
            Thread thread = new Thread(task, "azan-remote-worker");
            thread.setDaemon(true);
            return thread;
        });
        final ServerSocket listening = socket;
        final ExecutorService pool = workers;
        Thread acceptor = new Thread(() -> accept(listening, pool), "azan-remote");
        acceptor.setDaemon(true);
        acceptor.start();
    }

    public synchronized void stop() {
        if (socket != null) closeQuietly(socket);
        if (workers != null) workers.shutdownNow();
        socket = null;
        workers = null;
        state = null;
    }

    public synchronized boolean isRunning() {
        return socket != null && !socket.isClosed();
    }

    public synchronized int getPort() {
        return isRunning() ? socket.getLocalPort() : -1;
    }

    public void setState(String json) {
        state = json.getBytes(StandardCharsets.UTF_8);
    }

    private void setPin(String value) {
        if (value == null || !value.matches("\\d{6}")) throw new IllegalArgumentException("The PIN must be six digits");
        pin = value.getBytes(StandardCharsets.UTF_8);
        synchronized (failures) {
            failures.clear();
        }
    }

    private void accept(ServerSocket listening, ExecutorService pool) {
        while (!listening.isClosed()) {
            Socket client = null;
            try {
                client = listening.accept();
                final Socket accepted = client;
                pool.execute(() -> serve(accepted));
            } catch (RejectedExecutionException e) {
                closeQuietly(client);
            } catch (IOException e) {
                closeQuietly(client);
                // Out of sockets, or closing: pause so a failure cannot spin the CPU.
                try {
                    Thread.sleep(50);
                } catch (InterruptedException stop) {
                    return;
                }
            }
        }
    }

    private void serve(Socket client) {
        try {
            client.setSoTimeout(TIMEOUT_MS);
            OutputStream out = client.getOutputStream();
            try {
                handle(client, out);
            } catch (HttpError e) {
                send(out, e.status, "text/plain; charset=utf-8", new byte[0], false);
                drain(client);
            }
        } catch (IOException | RuntimeException e) {
            // The other device went away or sent nonsense. Nothing to do.
        } finally {
            closeQuietly(client);
        }
    }

    private void handle(Socket client, OutputStream out) throws IOException, HttpError {
        InputStream in = new BufferedInputStream(client.getInputStream());
        String[] lines = readHeader(in).split("\r\n");
        String[] request = lines[0].split(" ");
        if (request.length != 3) throw new HttpError(400);
        String method = request[0];
        String path = request[1].split("\\?", 2)[0];

        Map<String, String> headers = new HashMap<>();
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon > 0) {
                headers.put(lines[i].substring(0, colon).trim().toLowerCase(Locale.ROOT), lines[i].substring(colon + 1).trim());
            }
        }

        if (path.startsWith("/api/")) {
            checkPin(client.getInetAddress().getHostAddress(), headers.get("x-azan-pin"));
            if (path.equals("/api/state") && method.equals("GET")) {
                byte[] current = state;
                if (current == null) throw new HttpError(503);
                send(out, 200, "application/json; charset=utf-8", current, false);
            } else if (path.equals("/api/command") && method.equals("POST")) {
                listener.onCommand(new String(readBody(in, headers.get("content-length")), StandardCharsets.UTF_8));
                send(out, 204, null, new byte[0], false);
            } else {
                throw new HttpError(404);
            }
            return;
        }
        if (!method.equals("GET") && !method.equals("HEAD")) throw new HttpError(405);
        sendAsset(out, path, method.equals("HEAD"));
    }

    private void checkPin(String address, String given) throws HttpError {
        if (given == null || given.isEmpty()) throw new HttpError(401);
        synchronized (failures) {
            Failures record = failures.get(address);
            long now = System.nanoTime() / 1_000_000;
            if (record != null && record.lockedUntil != 0) {
                if (now < record.lockedUntil) throw new HttpError(429);
                failures.remove(address);
                record = null;
            }
            if (MessageDigest.isEqual(pin, given.getBytes(StandardCharsets.UTF_8))) {
                failures.remove(address);
                return;
            }
            if (record == null) {
                record = new Failures();
                failures.put(address, record);
            }
            record.count++;
            if (record.count >= MAX_TRIES) record.lockedUntil = now + LOCKOUT_MS;
        }
        throw new HttpError(401);
    }

    private void sendAsset(OutputStream out, String path, boolean headOnly) throws IOException, HttpError {
        String file = path.equals("/") ? "remote.html" : path.substring(1);
        // Only plain names inside these folders: no "..", no encoded characters.
        if (!file.matches("remote\\.html|(css|js|fonts|vendor)/[A-Za-z0-9_-]+\\.(css|js|woff2|svg)")) throw new HttpError(404);
        InputStream asset;
        try {
            asset = assets.open(file);
        } catch (IOException e) {
            throw new HttpError(404);
        }
        try {
            send(out, 200, typeOf(file), readAll(asset), headOnly);
        } finally {
            asset.close();
        }
    }

    private static String typeOf(String file) {
        if (file.endsWith(".html")) return "text/html; charset=utf-8";
        if (file.endsWith(".css")) return "text/css; charset=utf-8";
        if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (file.endsWith(".svg")) return "image/svg+xml";
        return "font/woff2";
    }

    private static String readHeader(InputStream in) throws IOException, HttpError {
        ByteArrayOutputStream header = new ByteArrayOutputStream();
        int matched = 0;
        while (matched < 4) {
            int b = in.read();
            if (b < 0) throw new HttpError(400);
            header.write(b);
            if (header.size() > MAX_HEADER) throw new HttpError(431);
            if (b == (matched % 2 == 0 ? '\r' : '\n')) matched++;
            else matched = b == '\r' ? 1 : 0;
        }
        return new String(header.toByteArray(), StandardCharsets.ISO_8859_1);
    }

    private static byte[] readBody(InputStream in, String lengthHeader) throws IOException, HttpError {
        int length;
        try {
            length = Integer.parseInt(lengthHeader);
        } catch (NumberFormatException e) {
            throw new HttpError(411);
        }
        if (length < 0) throw new HttpError(400);
        if (length > MAX_BODY) throw new HttpError(413);
        byte[] body = new byte[length];
        for (int read = 0; read < length; ) {
            int n = in.read(body, read, length - read);
            if (n < 0) throw new HttpError(400);
            read += n;
        }
        return body;
    }

    /**
     * Reads what is left of a refused request. Closing with unread data would
     * reset the connection, and the browser would never see the answer.
     */
    private static void drain(Socket client) throws IOException {
        client.shutdownOutput();
        client.setSoTimeout(1_000);
        InputStream in = client.getInputStream();
        byte[] buffer = new byte[16 * 1024];
        for (int total = 0, n; total < MAX_BODY && (n = in.read(buffer)) > 0; ) total += n;
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
        return out.toByteArray();
    }

    private static void send(OutputStream out, int status, String type, byte[] body, boolean headOnly) throws IOException {
        StringBuilder head = new StringBuilder("HTTP/1.1 ").append(status).append(status < 400 ? " OK" : " Error").append("\r\n");
        if (type != null) head.append("Content-Type: ").append(type).append("\r\n");
        if (status != 204) head.append("Content-Length: ").append(body.length).append("\r\n");
        head.append("Cache-Control: no-store\r\n")
            .append("X-Content-Type-Options: nosniff\r\n")
            .append("X-Frame-Options: DENY\r\n")
            .append("Referrer-Policy: no-referrer\r\n")
            .append("Connection: close\r\n\r\n");
        out.write(head.toString().getBytes(StandardCharsets.ISO_8859_1));
        if (!headOnly) out.write(body);
        out.flush();
    }

    private static void closeQuietly(java.io.Closeable c) {
        try {
            if (c != null) c.close();
        } catch (IOException ignored) {
            // Already closed.
        }
    }
}
