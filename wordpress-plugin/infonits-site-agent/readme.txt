=== Infonits Site Agent ===
Contributors: infonits
Tags: monitoring, health, maintenance
Requires at least: 6.0
Requires PHP: 7.4
Stable tag: 2.0.0
License: GPLv2 or later

Health reports for Infonits Website Care, plus plugin and theme updates you approve from Website Care.

== Installation ==

1. Upload and activate the plugin.
2. Open Settings > Infonits Site Agent.
3. Copy the single connection code from the Infonits Finance Website care page.
4. Paste it and click Connect & send test.

== Changelog ==

= 2.0.0 =
* Reports every 15 minutes instead of hourly.
* Sends the plugin and theme list with versions, available updates and auto-update state.
* Runs plugin and theme updates and auto-update changes queued in Website Care. Each request runs once and the result is reported back.
* New "Allow Website Care to update plugins and themes" setting (on by default) and a Disconnect button.

= 1.2.1 =
* Fixed browser validation blocking connection-code setup when optional manual fields are empty.

= 1.2.0 =
* Added one-code connection setup so no individual value can be missed.
* Removed the duplicate send button and now names any missing field precisely.

= 1.1.0 =
* Added one-step save and connection test.
* Shows the exact Website Care API error when a report cannot be sent.

== Data sent ==

Site name, WordPress, PHP and database versions, available core update, installed plugins and themes with versions, available updates and auto-update state, HTTPS state, debug state, plugin version and site URL. Posts, users, passwords and database content are never sent.
