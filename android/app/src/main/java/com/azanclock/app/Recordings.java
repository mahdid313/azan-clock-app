package com.azanclock.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Recordings added after the app was installed, kept on the phone in the same
 * three folders as the built-in ones. A file here is used in place of a
 * built-in one with the same name. No Android code, so it is tested in plain Java.
 */
public class Recordings {

    static final List<String> FOLDERS = Collections.unmodifiableList(Arrays.asList("Azan", "Duas", "Tasbeeh"));
    static final long MAX_SIZE = 300L * 1024 * 1024;
    // Always leave some room, so a full phone cannot stop the clock saving its settings.
    static final long SPARE_SPACE = 50L * 1024 * 1024;
    // One plain file name: no folders, no hidden files, nothing special in a web address.
    private static final Pattern NAME = Pattern.compile("[^./\\\\\\p{Cntrl}%?#\"<>|:*][^/\\\\\\p{Cntrl}%?#\"<>|:*]*\\.(?i:mp3|m4a)");

    private final File root;

    public Recordings(File root) {
        this.root = root;
    }

    public File getRoot() {
        return root;
    }

    public static boolean isValid(String folder, String name) {
        return FOLDERS.contains(folder) && name != null && NAME.matcher(name).matches()
            && name.length() <= 100 && name.getBytes(StandardCharsets.UTF_8).length <= 200;
    }

    public List<String> list(String folder) {
        List<String> names = new ArrayList<>();
        String[] found = FOLDERS.contains(folder) ? new File(root, folder).list() : null;
        if (found != null) {
            for (String name : found) if (isValid(folder, name)) names.add(name);
        }
        Collections.sort(names, String.CASE_INSENSITIVE_ORDER);
        return names;
    }

    /** Opens an added recording, or returns null if there is none by that name. */
    public InputStream open(String folder, String name) throws IOException {
        File file = file(folder, name);
        return file.isFile() ? new FileInputStream(file) : null;
    }

    public boolean delete(String folder, String name) throws IOException {
        return file(folder, name).delete();
    }

    /** Saves exactly {@code length} bytes. The recording appears only once it is complete. */
    public void save(String folder, String name, InputStream in, long length) throws IOException {
        File target = file(folder, name);
        if (length <= 0 || length > MAX_SIZE) throw new IOException("That recording is empty or too large");
        File parent = target.getParentFile();
        if (!parent.isDirectory() && !parent.mkdirs()) throw new IOException("Could not create the folder");
        if (parent.getUsableSpace() < length + SPARE_SPACE) throw new IOException("There is not enough space on the clock");
        File partial = File.createTempFile("incoming", ".part", parent);
        try {
            try (OutputStream out = new FileOutputStream(partial)) {
                byte[] buffer = new byte[64 * 1024];
                long left = length;
                boolean first = true;
                while (left > 0) {
                    int n = in.read(buffer, 0, (int) Math.min(buffer.length, left));
                    if (n < 0) throw new IOException("The recording did not arrive completely");
                    // A web page saved under an audio name is the usual mistake.
                    if (first && buffer[0] == '<') throw new IOException("That file is not a recording");
                    first = false;
                    out.write(buffer, 0, n);
                    left -= n;
                }
            }
            if (!partial.renameTo(target)) throw new IOException("Could not save the recording");
        } finally {
            partial.delete();
        }
    }

    public void download(String folder, String name, URL url, long length) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        // Compression would hide the true length.
        connection.setRequestProperty("Accept-Encoding", "identity");
        try {
            if (connection.getResponseCode() != 200) throw new IOException("The library answered " + connection.getResponseCode());
            try (InputStream in = connection.getInputStream()) {
                save(folder, name, in, length);
            }
        } finally {
            connection.disconnect();
        }
    }

    /** Clears up anything left by a power cut in the middle of a download. */
    public void removePartials() {
        for (String folder : FOLDERS) {
            File[] files = new File(root, folder).listFiles((dir, name) -> name.endsWith(".part"));
            if (files != null) for (File file : files) file.delete();
        }
    }

    private File file(String folder, String name) throws IOException {
        if (!isValid(folder, name)) throw new IOException("That file name cannot be used");
        return new File(new File(root, folder), name);
    }
}
