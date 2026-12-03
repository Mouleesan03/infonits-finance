=== Infonits Site Agent ===
Contributors: infonits
Tags: monitoring, health, maintenance
Requires at least: 6.0
Requires PHP: 7.4
Stable tag: 2.1.1
License: GPLv2 or later

Health reports for Infonits Website Care, plus plugin and theme updates you approve from Website Care.

== Installation ==

1. Upload and activate the plugin.
2. Open Settings > Infonits Site Agent.
3. Copy the single connection code from the Infonits Finance Website care page.
4. Paste it and click Connect & send test.

== Changelog ==

= 2.1.1 =
* Lighter on the website: the change log is written once per request, nothing is recorded while disconnected, and failed-login counting stops writing during an attack.
* Store totals use one WooCommerce Analytics query when available and are recounted every 30 minutes at most; the fallback reads orders in small pages.
* Errors while building a report or reading the store can no longer break the scheduled run.
* Deleting the plugin removes all of its settings and data. Deactivating it ends the update lock.

= 2.1.0 =
* Update lock: stops automatic updates and blocks updating, installing and deleting plugins and themes in wp-admin. Turned on and off from Website Care.
* Change log of plugin, theme, core, user, key setting and published content changes.
* PHP errors: fatal errors are caught even with debugging off, and the last errors in the error log are summarised.
* WooCommerce: last order time, orders waiting to ship, and daily order and revenue totals for 30 days.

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

Site name, WordPress, PHP and database versions, available core update, installed plugins and themes with versions, available updates and auto-update state, HTTPS state, debug state, update lock state, plugin version and site URL. A change log (what changed, with the WordPress user name that changed it, and titles of published or trashed posts, pages and products), the number of failed logins in 24 hours, PHP error messages with file and line, and for WooCommerce stores daily order counts and revenue totals. Passwords, post content, customer details and database content are never sent.
