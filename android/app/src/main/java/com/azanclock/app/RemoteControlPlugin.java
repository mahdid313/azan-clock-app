package com.azanclock.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.Collections;

/** Connects the web app (js/remote-host.js) to {@link RemoteServer}. */
@CapacitorPlugin(name = "RemoteControl")
public class RemoteControlPlugin extends Plugin {

    private static final int PORT = 8765;
    private RemoteServer server;

    @Override
    public void load() {
        server = new RemoteServer(
            path -> getContext().getAssets().open("public/" + path),
            json -> notifyListeners("command", new JSObject().put("json", json))
        );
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

    @Override
    protected void handleOnDestroy() {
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
