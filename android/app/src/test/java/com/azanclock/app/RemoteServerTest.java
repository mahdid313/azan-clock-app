package com.azanclock.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class RemoteServerTest {

    private static final String PIN = "123456";
    private final List<String> commands = new CopyOnWriteArrayList<>();
    private RemoteServer server;
    private Recordings recordings;
    private int added;

    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Before
    public void start() throws IOException {
        recordings = new Recordings(folder.getRoot());
        server = new RemoteServer(path -> {
            if (path.equals("Duas/Juz 30.mp3")) return new ByteArrayInputStream("0123456789".getBytes(StandardCharsets.UTF_8));
            if (!path.equals("remote.html") && !path.equals("js/remote.js")) throw new FileNotFoundException(path);
            return new ByteArrayInputStream(("file " + path).getBytes(StandardCharsets.UTF_8));
        }, recordings, new RemoteServer.Listener() {
            @Override
            public void onCommand(String json) {
                commands.add(json);
            }

            @Override
            public void onRecordingAdded() {
                added++;
            }
        });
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

    private String put(String path, String pin, String body) throws IOException {
        return raw("PUT /api/recordings/" + path + " HTTP/1.1\r\nX-Azan-Pin: " + pin + "\r\nContent-Length: " + body.length() + "\r\n\r\n" + body);
    }

    @Test
    public void addsARecordingAndServesIt() throws IOException {
        assertEquals(401, status(put("Duas/New.mp3", "999999", "ID3 sound")));
        assertEquals(0, added);
        assertEquals(204, status(put("Duas/%D8%AF%D8%B9%D8%A7%D8%A1%20(1).mp3", PIN, "ID3 sound")));
        assertEquals(1, added);
        assertEquals("[دعاء (1).mp3]", recordings.list("Duas").toString());
        assertTrue(get("/Duas/%D8%AF%D8%B9%D8%A7%D8%A1%20(1).mp3", null).endsWith("ID3 sound"));
    }

    @Test
    public void anAddedRecordingReplacesABuiltInOne() throws IOException {
        put("Duas/Juz%2030.mp3", PIN, "newer");
        assertTrue(get("/Duas/Juz%2030.mp3", null).endsWith("newer"));
        recordings.delete("Duas", "Juz 30.mp3");
        assertTrue(get("/Duas/Juz%2030.mp3", null).endsWith("0123456789"));
    }

    @Test
    public void refusesBadRecordings() throws IOException {
        for (String path : new String[] {"Duas/%2e%2e%2fx.mp3", "Duas/..%5cx.mp3", "Duas/.hidden.mp3", "Other/x.mp3", "Duas/x.exe", "Duas/a/b.mp3", "Duas/%zz.mp3"}) {
            assertEquals(path, 400, status(put(path, PIN, "sound")));
        }
        assertTrue(put("Duas/page.mp3", PIN, "<html>").endsWith("That file is not a recording"));
        // Cut off half way: nothing is kept, not even the partial file.
        raw("PUT /api/recordings/Duas/half.mp3 HTTP/1.1\r\nX-Azan-Pin: " + PIN + "\r\nContent-Length: 100\r\n\r\nshort");
        assertEquals(0, added);
        assertEquals(0, new File(folder.getRoot(), "Duas").list().length);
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
