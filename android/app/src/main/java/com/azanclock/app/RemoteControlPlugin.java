package com.azanclock.app;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.net.URL;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Connects the web app (js/native.js) to {@link RemoteServer} and {@link Recordings}. */
@CapacitorPlugin(name = "RemoteControl")
public class RemoteControlPlugin extends Plugin {

    private static final int PORT = 8765;
    private final ExecutorService downloads = Executors.newSingleThreadExecutor();
    private RemoteServer server;
    private Recordings recordings;

    @Override
    public void load() {
        recordings = new Recordings(new File(getContext().getFilesDir(), "recordings"));
        recordings.removePartials();
        server = new RemoteServer(path -> getContext().getAssets().open("public/" + path), recordings, new RemoteServer.Listener() {
            @Override
            public void onCommand(String json) {
                notifyListeners("command", new JSObject().put("json", json));
            }

            @Override
            public void onRecordingAdded() {
                notifyListeners("recordingAdded", new JSObject());
            }
        });
    }

    @PluginMethod
    public void start(PluginCall call) {
        try {
            server.start(PORT, call.getString("pin"));
            call.resolve(info());
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        server.stop();
        call.resolve();
    }

    @PluginMethod
    public void publish(PluginCall call) {
        String state = call.getString("state");
        if (state == null) {
            call.reject("state is required");
            return;
        }
        server.setState(state);
        call.resolve();
    }

    @PluginMethod
    public void getInfo(PluginCall call) {
        call.resolve(info());
    }

    /** { root, Azan: [names], Duas: [names], Tasbeeh: [names] } */
    @PluginMethod
    public void listRecordings(PluginCall call) {
        JSObject result = new JSObject().put("root", recordings.getRoot().getAbsolutePath());
        for (String folder : Recordings.FOLDERS) result.put(folder, new JSArray(recordings.list(folder)));
        call.resolve(result);
    }

    @PluginMethod
    public void deleteRecording(PluginCall call) {
        try {
            recordings.delete(call.getString("folder"), call.getString("name"));
            call.resolve();
        } catch (IOException e) {
            call.reject(e.getMessage(), e);
        }
    }

    @PluginMethod
    public void downloadRecording(PluginCall call) {
        downloads.execute(() -> {
            try {
                URL url = new URL(call.getString("url"));
                if (!url.getProtocol().equals("https") || !url.getHost().equals("raw.githubusercontent.com")) {
                    throw new IOException("Recordings are only downloaded from GitHub");
                }
                recordings.download(call.getString("folder"), call.getString("name"), url, call.getInt("size", 0));
                call.resolve();
            } catch (IOException | RuntimeException e) {
                call.reject(e.getMessage(), new Exception(e));
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        downloads.shutdownNow();
        server.stop();
    }

    private JSObject info() {
        String address = localAddress();
        JSObject result = new JSObject();
        if (address != null && server.isRunning()) result.put("url", "http://" + address + ":" + server.getPort());
        return result;
    }

    /** This phone's address on the home network, preferring Wi-Fi over anything else. */
    private static String localAddress() {
        String other = null;
        try {
            for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!network.isUp() || network.isLoopback()) continue;
                for (InetAddress address : Collections.list(network.getInetAddresses())) {
                    if (!(address instanceof Inet4Address) || !address.isSiteLocalAddress()) continue;
                    String name = network.getName();
                    if (name.startsWith("wlan") || name.startsWith("eth")) return address.getHostAddress();
                    // A mobile data address is no use: nothing at home can reach it.
                    if (!name.startsWith("rmnet") && !name.startsWith("tun")) other = address.getHostAddress();
                }
            }
        } catch (SocketException e) {
            return null;
        }
        return other;
    }
}
