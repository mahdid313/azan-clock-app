package com.azanclock.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

public class RemoteServerTest {

    private static final String PIN = "123456";
    private final List<String> commands = new CopyOnWriteArrayList<>();
    private RemoteServer server;

    @Before
    public void start() throws IOException {
        server = new RemoteServer(path -> {
            if (path.equals("Duas/Juz 30.mp3")) return new ByteArrayInputStream("0123456789".getBytes(StandardCharsets.UTF_8));
            if (!path.equals("remote.html") && !path.equals("js/remote.js")) throw new FileNotFoundException(path);
            return new ByteArrayInputStream(("file " + path).getBytes(StandardCharsets.UTF_8));
        }, commands::add);
        server.start(0, PIN);
        server.setState("{\"title\":\"الفجر\"}");
    }

    @After
    public void stop() {
        server.stop();
    }

    private String raw(String request) throws IOException {
        try (Socket socket = new Socket("127.0.0.1", server.getPort())) {
            socket.getOutputStream().write(request.getBytes(StandardCharsets.UTF_8));
            socket.shutdownOutput();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            InputStream in = socket.getInputStream();
            for (int b; (b = in.read()) >= 0; ) out.write(b);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private int status(String response) {
        return Integer.parseInt(response.split(" ")[1]);
    }

    private String get(String path, String pin) throws IOException {
        return raw("GET " + path + " HTTP/1.1\r\nHost: x\r\n" + (pin == null ? "" : "X-Azan-Pin: " + pin + "\r\n") + "\r\n");
    }

    private String post(String pin, String body) throws IOException {
        int length = body.getBytes(StandardCharsets.UTF_8).length;
        return raw("POST /api/command HTTP/1.1\r\nx-azan-pin: " + pin + "\r\nContent-Length: " + length + "\r\n\r\n" + body);
    }

    @Test
    public void servesTheRemotePageWithoutAPin() throws IOException {
        assertTrue(get("/", null).endsWith("file remote.html"));
        assertTrue(get("/js/remote.js", null).contains("text/javascript"));
    }

    @Test
    public void refusesFilesOutsideTheRemote() throws IOException {
        for (String path : new String[] {"/index.html", "/../secret", "/js/../../x.js", "/js/%2e%2e/x.js", "/Azan/missing.mp3", "/Azan/../js/remote.js", "/Duas/%2e%2e/x.mp3", "/Timing/a.mp3", "//etc/passwd"}) {
            assertEquals(path, 404, status(get(path, null)));
        }
    }

    @Test
    public void stateNeedsThePin() throws IOException {
        assertEquals(401, status(get("/api/state", null)));
        assertEquals(401, status(get("/api/state", "000000")));
        String ok = get("/api/state", PIN);
        assertEquals(200, status(ok));
        assertTrue(ok.endsWith("{\"title\":\"الفجر\"}"));
    }

    @Test
    public void commandsNeedThePinAndArriveIntact() throws IOException {
        assertEquals(401, status(post("999999", "{\"type\":\"stop\"}")));
        assertTrue(commands.isEmpty());
        assertEquals(204, status(post(PIN, "{\"name\":\"مسجد\"}")));
        assertEquals("{\"name\":\"مسجد\"}", commands.get(0));
    }

    @Test
    public void locksOutAfterRepeatedWrongPins() throws IOException {
        for (int i = 0; i < RemoteServer.MAX_TRIES; i++) assertEquals(401, status(get("/api/state", "00000" + i)));
        assertEquals("even the right PIN waits", 429, status(get("/api/state", PIN)));
        server.start(0, "654321");
        assertEquals("a new PIN clears the lock", 200, status(get("/api/state", "654321")));
    }

    @Test
    public void missingPinDoesNotCountAsAGuess() throws IOException {
        for (int i = 0; i < 20; i++) get("/api/state", null);
        assertEquals(200, status(get("/api/state", PIN)));
    }

    private String part(String range) throws IOException {
        return raw("GET /Duas/Juz%2030.mp3 HTTP/1.1\r\nRange: " + range + "\r\n\r\n");
    }

    @Test
    public void streamsRecordingsWholeOrInParts() throws IOException {
        String whole = get("/Duas/Juz%2030.mp3", null);
        assertEquals(200, status(whole));
        assertTrue(whole.contains("Accept-Ranges: bytes") && whole.endsWith("\r\n\r\n0123456789"));
        assertEquals(206, status(part("bytes=2-4")));
        assertTrue(part("bytes=2-4").contains("Content-Range: bytes 2-4/10"));
        assertTrue(part("bytes=2-4").endsWith("\r\n\r\n234"));
        assertTrue(part("bytes=7-").endsWith("\r\n\r\n789"));
        assertTrue(part("bytes=0-999").endsWith("\r\n\r\n0123456789"));
        assertTrue(part("bytes=-2").endsWith("\r\n\r\n89"));
        assertEquals(416, status(part("bytes=10-")));
        assertEquals("odd ranges are ignored", 200, status(part("bytes=-")));
    }

    @Test
    public void tellsSpeakersTheTime() throws IOException {
        assertTrue(get("/api/state", PIN).matches("(?s).*X-Clock-Time: \\d{13}\r\n.*"));
    }

    @Test
    public void survivesBadRequests() throws IOException {
        assertEquals(400, status(raw("nonsense\r\n\r\n")));
        assertEquals(405, status(raw("DELETE / HTTP/1.1\r\n\r\n")));
        assertEquals(411, status(raw("POST /api/command HTTP/1.1\r\nX-Azan-Pin: " + PIN + "\r\n\r\n")));
        assertEquals(413, status(raw("POST /api/command HTTP/1.1\r\nX-Azan-Pin: " + PIN + "\r\nContent-Length: 99999999\r\n\r\n")));
        assertEquals(200, status(get("/", null)));
    }

    @Test
    public void stopsAndRestarts() throws IOException {
        server.stop();
        assertFalse(server.isRunning());
        server.start(0, PIN);
        assertEquals("no state until the clock publishes", 503, status(get("/api/state", PIN)));
    }
}
