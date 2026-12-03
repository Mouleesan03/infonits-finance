<?php
/**
 * Plugin Name: Infonits Site Agent
 * Description: Connects this website to Infonits Website Care: health and update reports, plus plugin and theme updates you approve from Website Care.
 * Version: 2.0.0
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Author: Infonits
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
    exit;
}

define('INFONITS_SITE_AGENT_VERSION', '2.0.0');
define('INFONITS_SITE_AGENT_CRON', 'infonits_site_agent_hourly');
define('INFONITS_SITE_AGENT_SCHEDULE', 'infonits_fifteen_minutes');

/* -------------------------------------------------------------------------
 * Schedule: report every 15 minutes.
 * ---------------------------------------------------------------------- */

add_filter('cron_schedules', function ($schedules) {
    $schedules[INFONITS_SITE_AGENT_SCHEDULE] = array(
        'interval' => 15 * MINUTE_IN_SECONDS,
        'display' => 'Every 15 minutes (Infonits)',
    );
    return $schedules;
});

function infonits_site_agent_schedule() {
    if (infonits_site_agent_token() === '') {
        return;
    }
    $event = wp_get_scheduled_event(INFONITS_SITE_AGENT_CRON);
    if ($event && $event->schedule === INFONITS_SITE_AGENT_SCHEDULE) {
        return;
    }
    wp_clear_scheduled_hook(INFONITS_SITE_AGENT_CRON);
    wp_schedule_event(time() + 60, INFONITS_SITE_AGENT_SCHEDULE, INFONITS_SITE_AGENT_CRON);
}
// Sites upgraded from 1.x were on the hourly schedule.
add_action('init', 'infonits_site_agent_schedule');

function infonits_site_agent_activate() {
    infonits_site_agent_schedule();
}
register_activation_hook(__FILE__, 'infonits_site_agent_activate');

function infonits_site_agent_deactivate() {
    wp_clear_scheduled_hook(INFONITS_SITE_AGENT_CRON);
}
register_deactivation_hook(__FILE__, 'infonits_site_agent_deactivate');

/* -------------------------------------------------------------------------
 * Health report. Never includes posts, users, passwords or database content.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_load_admin_includes() {
    if (!function_exists('get_plugins')) {
        require_once ABSPATH . 'wp-admin/includes/plugin.php';
    }
    if (!function_exists('wp_get_update_data')) {
        require_once ABSPATH . 'wp-admin/includes/update.php';
    }
}

function infonits_site_agent_plugins() {
    infonits_site_agent_load_admin_includes();
    $updates = get_site_transient('update_plugins');
    $auto = (array) get_site_option('auto_update_plugins', array());
    $list = array();
    foreach (get_plugins() as $file => $data) {
        if ($file === plugin_basename(__FILE__)) {
            continue;
        }
        $new = isset($updates->response[$file]->new_version) ? (string) $updates->response[$file]->new_version : '';
        $list[] = array(
            'file' => substr((string) $file, 0, 200),
            'name' => substr(wp_strip_all_tags((string) $data['Name']), 0, 120),
            'version' => substr((string) $data['Version'], 0, 30),
            'newVersion' => substr($new, 0, 30),
            'active' => is_plugin_active($file),
            'autoUpdate' => in_array($file, $auto, true),
        );
        if (count($list) >= 150) {
            break;
        }
    }
    return $list;
}

function infonits_site_agent_themes() {
    $updates = get_site_transient('update_themes');
    $active = get_stylesheet();
    $list = array();
    foreach (wp_get_themes() as $slug => $theme) {
        $new = isset($updates->response[$slug]['new_version']) ? (string) $updates->response[$slug]['new_version'] : '';
        $list[] = array(
            'slug' => substr((string) $slug, 0, 120),
            'name' => substr(wp_strip_all_tags((string) $theme->get('Name')), 0, 120),
            'version' => substr((string) $theme->get('Version'), 0, 30),
            'newVersion' => substr($new, 0, 30),
            'active' => $slug === $active,
        );
        if (count($list) >= 40) {
            break;
        }
    }
    return $list;
}

function infonits_site_agent_core_update() {
    $core = get_site_transient('update_core');
    if (!empty($core->updates) && is_array($core->updates)) {
        foreach ($core->updates as $offer) {
            if (isset($offer->response) && $offer->response === 'upgrade') {
                return substr((string) $offer->current, 0, 30);
            }
        }
    }
    return '';
}

function infonits_site_agent_health() {
    infonits_site_agent_load_admin_includes();
    $updates = wp_get_update_data();
    $theme = wp_get_theme();
    global $wpdb;

    return array(
        'agentVersion' => INFONITS_SITE_AGENT_VERSION,
        'siteName' => substr(wp_strip_all_tags((string) get_bloginfo('name')), 0, 160),
        'wordpressVersion' => get_bloginfo('version'),
        'coreUpdate' => infonits_site_agent_core_update(),
        'phpVersion' => PHP_VERSION,
        'databaseVersion' => isset($wpdb) ? substr((string) $wpdb->db_version(), 0, 30) : '',
        'activeTheme' => $theme->get('Name') . ' ' . $theme->get('Version'),
        'pluginUpdates' => isset($updates['counts']['plugins']) ? (int) $updates['counts']['plugins'] : 0,
        'themeUpdates' => isset($updates['counts']['themes']) ? (int) $updates['counts']['themes'] : 0,
        'debugEnabled' => defined('WP_DEBUG') && WP_DEBUG,
        'httpsEnabled' => is_ssl() || strpos(home_url('/'), 'https://') === 0,
        'remoteUpdates' => infonits_site_agent_remote_allowed(),
        'plugins' => infonits_site_agent_plugins(),
        'themes' => infonits_site_agent_themes(),
    );
}

/* -------------------------------------------------------------------------
 * Connection settings.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_token() {
    return trim((string) get_option('infonits_site_agent_token', ''));
}

function infonits_site_agent_remote_allowed() {
    return get_option('infonits_site_agent_remote_updates', '1') === '1';
}

/* -------------------------------------------------------------------------
 * Commands from Website Care. They only arrive in the reply to this site's
 * own authenticated report, so Website Care never connects into the site.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_run_commands($commands) {
    if (!is_array($commands) || empty($commands)) {
        return array();
    }
    $done = (array) get_option('infonits_site_agent_done_commands', array());
    $results = array();
    foreach (array_slice($commands, 0, 10) as $command) {
        if (!is_array($command) || empty($command['id']) || empty($command['type'])) {
            continue;
        }
        $id = sanitize_text_field((string) $command['id']);
        // A command is never run twice, even if Website Care sends it again.
        if (in_array($id, $done, true)) {
            continue;
        }
        $type = sanitize_key((string) $command['type']);
        $target = isset($command['target']) ? sanitize_text_field((string) $command['target']) : '';
        if (!infonits_site_agent_remote_allowed()) {
            $result = array('ok' => false, 'message' => 'Remote updates are turned off on this website.');
        } else {
            $result = infonits_site_agent_run_command($type, $target);
        }
        $results[] = array(
            'id' => $id,
            'ok' => (bool) $result['ok'],
            'message' => substr((string) $result['message'], 0, 300),
            'finishedAt' => gmdate('c'),
        );
        $done[] = $id;
    }
    update_option('infonits_site_agent_done_commands', array_slice($done, -100), false);
    return $results;
}

function infonits_site_agent_upgrader_includes() {
    infonits_site_agent_load_admin_includes();
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/misc.php';
    require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
}

function infonits_site_agent_update_plugin($file) {
    infonits_site_agent_upgrader_includes();
    $installed = get_plugins();
    if (!isset($installed[$file])) {
        return array('ok' => false, 'message' => 'Plugin is not installed.');
    }
    wp_update_plugins();
    $updates = get_site_transient('update_plugins');
    if (empty($updates->response[$file])) {
        return array('ok' => true, 'message' => $installed[$file]['Name'] . ' is already up to date.');
    }
    $was_active = is_plugin_active($file);
    $skin = new Automatic_Upgrader_Skin();
    $upgrader = new Plugin_Upgrader($skin);
    $result = $upgrader->upgrade($file);
    if (is_wp_error($result)) {
        return array('ok' => false, 'message' => $result->get_error_message());
    }
    if (!$result) {
        $messages = $skin->get_upgrade_messages();
        return array('ok' => false, 'message' => $messages ? wp_strip_all_tags(end($messages)) : 'Update failed.');
    }
    if ($was_active && !is_plugin_active($file)) {
        activate_plugin($file, '', false, true);
    }
    wp_clean_plugins_cache();
    $fresh = get_plugins();
    $version = isset($fresh[$file]['Version']) ? $fresh[$file]['Version'] : '';
    return array('ok' => true, 'message' => $installed[$file]['Name'] . ' updated to ' . $version . '.');
}

function infonits_site_agent_update_theme($slug) {
    infonits_site_agent_upgrader_includes();
    $theme = wp_get_theme($slug);
    if (!$theme->exists()) {
        return array('ok' => false, 'message' => 'Theme is not installed.');
    }
    wp_update_themes();
    $updates = get_site_transient('update_themes');
    if (empty($updates->response[$slug])) {
        return array('ok' => true, 'message' => $theme->get('Name') . ' is already up to date.');
    }
    $skin = new Automatic_Upgrader_Skin();
    $upgrader = new Theme_Upgrader($skin);
    $result = $upgrader->upgrade($slug);
    if (is_wp_error($result) || !$result) {
        return array('ok' => false, 'message' => is_wp_error($result) ? $result->get_error_message() : 'Update failed.');
    }
    return array('ok' => true, 'message' => $theme->get('Name') . ' updated.');
}

function infonits_site_agent_run_command($type, $target) {
    if (function_exists('set_time_limit')) {
        @set_time_limit(300);
    }
    switch ($type) {
        case 'update_plugin':
            return infonits_site_agent_update_plugin($target);
        case 'update_all_plugins':
            infonits_site_agent_upgrader_includes();
            wp_update_plugins();
            $updates = get_site_transient('update_plugins');
            $files = !empty($updates->response) ? array_keys((array) $updates->response) : array();
            $files = array_diff($files, array(plugin_basename(__FILE__)));
            if (empty($files)) {
                return array('ok' => true, 'message' => 'All plugins are already up to date.');
            }
            $failed = array();
            foreach ($files as $file) {
                $result = infonits_site_agent_update_plugin($file);
                if (!$result['ok']) {
                    $failed[] = $file;
                }
            }
            return empty($failed)
                ? array('ok' => true, 'message' => count($files) . ' plugins updated.')
                : array('ok' => false, 'message' => 'Could not update: ' . implode(', ', $failed));
        case 'update_theme':
            return infonits_site_agent_update_theme($target);
        case 'auto_update_on':
        case 'auto_update_off':
            infonits_site_agent_load_admin_includes();
            $installed = get_plugins();
            if (!isset($installed[$target])) {
                return array('ok' => false, 'message' => 'Plugin is not installed.');
            }
            $auto = (array) get_site_option('auto_update_plugins', array());
            $auto = array_values(array_diff($auto, array($target)));
            if ($type === 'auto_update_on') {
                $auto[] = $target;
            }
            update_site_option('auto_update_plugins', $auto);
            return array('ok' => true, 'message' => 'Auto-updates turned ' . ($type === 'auto_update_on' ? 'on' : 'off') . ' for ' . $installed[$target]['Name'] . '.');
        case 'refresh':
            infonits_site_agent_load_admin_includes();
            wp_update_plugins();
            wp_update_themes();
            wp_version_check();
            return array('ok' => true, 'message' => 'Update information refreshed.');
    }
    return array('ok' => false, 'message' => 'Unknown command.');
}

/* -------------------------------------------------------------------------
 * Sending the report.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_post($results = array()) {
    $app_url = untrailingslashit((string) get_option('infonits_site_agent_app_url', ''));
    $site_id = trim((string) get_option('infonits_site_agent_site_id', ''));
    $token = infonits_site_agent_token();
    $missing = array();
    if ($app_url === '') {
        $missing[] = 'Website Care URL';
    }
    if ($site_id === '') {
        $missing[] = 'Site ID';
    }
    if ($token === '') {
        $missing[] = 'Agent token';
    }
    if (!empty($missing)) {
        $error = 'Connection is incomplete. Missing: ' . implode(', ', $missing) . '.';
        update_option('infonits_site_agent_last_error', $error, false);
        return new WP_Error('infonits_not_connected', $error);
    }
    if (strpos($app_url, 'https://') !== 0 && strpos($app_url, 'http://localhost') !== 0) {
        $error = 'Website Care URL must use HTTPS.';
        update_option('infonits_site_agent_last_error', $error, false);
        return new WP_Error('infonits_insecure', $error);
    }

    $pending = (array) get_option('infonits_site_agent_pending_results', array());
    $response = wp_remote_post($app_url . '/api/website-care/heartbeat', array(
        'timeout' => 20,
        'redirection' => 0,
        'headers' => array(
            'Authorization' => 'Bearer ' . $token,
            'Content-Type' => 'application/json',
        ),
        'body' => wp_json_encode(array(
            'siteId' => $site_id,
            'siteUrl' => home_url('/'),
            'health' => infonits_site_agent_health(),
            'results' => array_slice(array_merge($pending, $results), -20),
        )),
    ));
    if (is_wp_error($response)) {
        update_option('infonits_site_agent_last_error', $response->get_error_message(), false);
        return $response;
    }

    $code = wp_remote_retrieve_response_code($response);
    $body = json_decode(wp_remote_retrieve_body($response), true);
    if ($code < 200 || $code >= 300) {
        $detail = is_array($body) && isset($body['error']) ? sanitize_text_field((string) $body['error']) : '';
        $error = 'Website Care returned HTTP ' . $code . ($detail !== '' ? ': ' . $detail : '.');
        update_option('infonits_site_agent_last_error', $error, false);
        return new WP_Error('infonits_agent_http', $error);
    }
    update_option('infonits_site_agent_last_sent', gmdate('c'), false);
    delete_option('infonits_site_agent_last_error');
    delete_option('infonits_site_agent_pending_results');
    return is_array($body) && isset($body['commands']) && is_array($body['commands']) ? $body['commands'] : array();
}

function infonits_site_agent_send_health() {
    $commands = infonits_site_agent_post();
    if (is_wp_error($commands)) {
        return $commands;
    }
    $results = infonits_site_agent_run_commands($commands);
    if (!empty($results)) {
        // Report the outcome straight away so Website Care shows it.
        $next = infonits_site_agent_post($results);
        if (is_wp_error($next)) {
            update_option('infonits_site_agent_pending_results', $results, false);
            return $next;
        }
    }
    return true;
}
add_action(INFONITS_SITE_AGENT_CRON, 'infonits_site_agent_send_health');

/* -------------------------------------------------------------------------
 * Settings screen.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_admin_menu() {
    add_options_page(
        'Infonits Site Agent',
        'Infonits Site Agent',
        'manage_options',
        'infonits-site-agent',
        'infonits_site_agent_settings_page'
    );
}
add_action('admin_menu', 'infonits_site_agent_admin_menu');

function infonits_site_agent_redirect($status) {
    wp_safe_redirect(add_query_arg(array('page' => 'infonits-site-agent', 'agent_status' => $status), admin_url('options-general.php')));
    exit;
}

function infonits_site_agent_handle_save_test() {
    if (!current_user_can('manage_options')) {
        wp_die(esc_html__('You are not allowed to do this.', 'infonits-site-agent'));
    }
    check_admin_referer('infonits_site_agent_save_test');
    $app_url = isset($_POST['infonits_site_agent_app_url'])
        ? esc_url_raw(wp_unslash($_POST['infonits_site_agent_app_url']))
        : (string) get_option('infonits_site_agent_app_url', '');
    $site_id = isset($_POST['infonits_site_agent_site_id'])
        ? sanitize_text_field(wp_unslash($_POST['infonits_site_agent_site_id']))
        : (string) get_option('infonits_site_agent_site_id', '');
    $token = isset($_POST['infonits_site_agent_token'])
        ? sanitize_text_field(wp_unslash($_POST['infonits_site_agent_token']))
        : infonits_site_agent_token();
    $setup_code = isset($_POST['infonits_site_agent_setup_code'])
        ? sanitize_text_field(wp_unslash($_POST['infonits_site_agent_setup_code']))
        : '';
    if ($setup_code !== '') {
        $normalized = strtr($setup_code, '-_', '+/');
        $remainder = strlen($normalized) % 4;
        if ($remainder) {
            $normalized .= str_repeat('=', 4 - $remainder);
        }
        $decoded = base64_decode($normalized, true);
        $connection = is_string($decoded) ? json_decode($decoded, true) : null;
        if (
            !is_array($connection) ||
            empty($connection['appUrl']) ||
            empty($connection['siteId']) ||
            empty($connection['token'])
        ) {
            update_option('infonits_site_agent_last_error', 'The connection code is invalid. Copy a fresh code from Website Care.', false);
            infonits_site_agent_redirect('error');
        }
        $app_url = esc_url_raw((string) $connection['appUrl']);
        $site_id = sanitize_text_field((string) $connection['siteId']);
        $token = sanitize_text_field((string) $connection['token']);
    }
    update_option('infonits_site_agent_app_url', $app_url, false);
    update_option('infonits_site_agent_site_id', $site_id, false);
    update_option('infonits_site_agent_token', $token, false);
    update_option('infonits_site_agent_remote_updates', isset($_POST['infonits_site_agent_remote_updates']) ? '1' : '0', false);
    infonits_site_agent_schedule();
    $result = infonits_site_agent_send_health();
    infonits_site_agent_redirect(is_wp_error($result) ? 'error' : 'sent');
}
add_action('admin_post_infonits_site_agent_save_test', 'infonits_site_agent_handle_save_test');

function infonits_site_agent_handle_disconnect() {
    if (!current_user_can('manage_options')) {
        wp_die(esc_html__('You are not allowed to do this.', 'infonits-site-agent'));
    }
    check_admin_referer('infonits_site_agent_disconnect');
    delete_option('infonits_site_agent_token');
    delete_option('infonits_site_agent_site_id');
    delete_option('infonits_site_agent_last_sent');
    wp_clear_scheduled_hook(INFONITS_SITE_AGENT_CRON);
    infonits_site_agent_redirect('disconnected');
}
add_action('admin_post_infonits_site_agent_disconnect', 'infonits_site_agent_handle_disconnect');

function infonits_site_agent_settings_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    $status = isset($_GET['agent_status']) ? sanitize_key(wp_unslash($_GET['agent_status'])) : '';
    $connected = infonits_site_agent_token() !== '';
    $last_sent = (string) get_option('infonits_site_agent_last_sent', '');
    $error = (string) get_option('infonits_site_agent_last_error', '');
    ?>
    <div class="wrap">
        <h1>Infonits Site Agent</h1>
        <p>Reports WordPress, PHP, plugin and theme versions and available updates to Infonits Website Care every 15 minutes. It never sends posts, users, passwords or database content.</p>
        <?php if ($status === 'sent') : ?>
            <div class="notice notice-success is-dismissible"><p>Connected. Health report sent.</p></div>
        <?php elseif ($status === 'disconnected') : ?>
            <div class="notice notice-info is-dismissible"><p>This website is disconnected from Website Care.</p></div>
        <?php elseif ($status === 'error') : ?>
            <div class="notice notice-error is-dismissible"><p><?php echo esc_html($error !== '' ? $error : 'Unable to send health report.'); ?></p></div>
        <?php endif; ?>

        <table class="widefat striped" style="max-width:640px;margin:16px 0">
            <tbody>
                <tr><td><strong>Status</strong></td><td><?php echo $connected ? 'Connected' : 'Not connected'; ?></td></tr>
                <tr><td><strong>Last report</strong></td><td><?php echo esc_html($last_sent !== '' ? $last_sent . ' (UTC)' : 'Not sent yet'); ?></td></tr>
                <tr><td><strong>Remote updates</strong></td><td><?php echo infonits_site_agent_remote_allowed() ? 'Allowed' : 'Off'; ?></td></tr>
                <?php if ($error !== '') : ?>
                    <tr><td><strong>Last error</strong></td><td><?php echo esc_html($error); ?></td></tr>
                <?php endif; ?>
            </tbody>
        </table>

        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="infonits_site_agent_save_test">
            <?php wp_nonce_field('infonits_site_agent_save_test'); ?>
            <h2><?php echo $connected ? 'Connection' : 'Connect this website'; ?></h2>
            <p>Copy the connection code from Infonits Finance → Website care and paste it below. Leave it empty to just send a new report.</p>
            <p>
                <label for="infonits_site_agent_setup_code"><strong>Connection code</strong></label><br>
                <textarea class="large-text code" rows="3" id="infonits_site_agent_setup_code" name="infonits_site_agent_setup_code" placeholder="Paste the complete connection code here"></textarea>
            </p>
            <p>
                <label>
                    <input type="checkbox" name="infonits_site_agent_remote_updates" value="1" <?php checked(infonits_site_agent_remote_allowed()); ?>>
                    Allow Website Care to update plugins and themes and change auto-updates
                </label>
            </p>
            <details>
                <summary>Advanced manual connection (optional)</summary>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="infonits_site_agent_app_url">Website Care URL</label></th>
                        <td><input class="regular-text" type="url" id="infonits_site_agent_app_url" name="infonits_site_agent_app_url" value="<?php echo esc_attr((string) get_option('infonits_site_agent_app_url', 'https://infonits-finance.vercel.app')); ?>"></td>
                    </tr>
                    <tr>
                        <th scope="row"><label for="infonits_site_agent_site_id">Site ID</label></th>
                        <td><input class="regular-text" type="text" id="infonits_site_agent_site_id" name="infonits_site_agent_site_id" value="<?php echo esc_attr((string) get_option('infonits_site_agent_site_id', '')); ?>"></td>
                    </tr>
                    <tr>
                        <th scope="row"><label for="infonits_site_agent_token">Agent token</label></th>
                        <td><input class="large-text code" type="password" id="infonits_site_agent_token" name="infonits_site_agent_token" value="<?php echo esc_attr(infonits_site_agent_token()); ?>" autocomplete="off"></td>
                    </tr>
                </table>
            </details>
            <?php submit_button($connected ? 'Save & send report' : 'Connect & send test'); ?>
        </form>

        <?php if ($connected) : ?>
            <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
                <input type="hidden" name="action" value="infonits_site_agent_disconnect">
                <?php wp_nonce_field('infonits_site_agent_disconnect'); ?>
                <?php submit_button('Disconnect', 'delete', 'submit', false); ?>
            </form>
        <?php endif; ?>
    </div>
    <?php
}
