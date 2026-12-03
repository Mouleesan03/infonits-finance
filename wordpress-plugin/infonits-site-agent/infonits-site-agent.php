<?php
/**
 * Plugin Name: Infonits Site Agent
 * Description: Connects this website to Infonits Website Care: health, updates, change log, PHP errors and store summary, plus plugin and theme updates you approve from Website Care.
 * Version: 2.1.1
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Author: Infonits
 * License: GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
    exit;
}

define('INFONITS_SITE_AGENT_VERSION', '2.1.1');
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

// Deleting the plugin removes everything it stored. Deactivating it also ends
// the update lock, because the lock only exists while the plugin runs.
function infonits_site_agent_uninstall() {
    wp_clear_scheduled_hook(INFONITS_SITE_AGENT_CRON);
    $options = array(
        'token', 'site_id', 'app_url', 'last_sent', 'last_error', 'remote_updates', 'update_lock',
        'done_commands', 'pending_results', 'activity', 'failed_logins', 'errors', 'errors_cleared',
    );
    foreach ($options as $option) {
        delete_option('infonits_site_agent_' . $option);
    }
    delete_transient('infonits_site_agent_shop');
}
register_uninstall_hook(__FILE__, 'infonits_site_agent_uninstall');

/* -------------------------------------------------------------------------
 * Health report. Never includes passwords, customer details or database content.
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
    infonits_site_agent_flush_log();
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
        'updateLock' => infonits_site_agent_locked(),
        'failedLogins' => infonits_site_agent_failed_logins(),
        'errorLogFound' => infonits_site_agent_log_path() !== '',
        'plugins' => infonits_site_agent_plugins(),
        'themes' => infonits_site_agent_themes(),
        'activity' => array_slice((array) get_option('infonits_site_agent_activity', array()), -40),
        'errors' => infonits_site_agent_errors(),
        'shop' => infonits_site_agent_shop(),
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

function infonits_site_agent_locked() {
    return get_option('infonits_site_agent_update_lock', '0') === '1';
}

/* -------------------------------------------------------------------------
 * Update lock. While on, WordPress makes no automatic updates and wp-admin
 * cannot update, install or delete plugins and themes. Updates started from
 * Website Care still run.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_auto_update_filter($update) {
    return infonits_site_agent_locked() ? false : $update;
}
add_filter('auto_update_plugin', 'infonits_site_agent_auto_update_filter', 100);
add_filter('auto_update_theme', 'infonits_site_agent_auto_update_filter', 100);
add_filter('auto_update_core', 'infonits_site_agent_auto_update_filter', 100);

add_filter('file_mod_allowed', function ($allowed, $context) {
    if (
        infonits_site_agent_locked() &&
        !defined('INFONITS_SITE_AGENT_RUNNING') &&
        in_array($context, array('capability_update_core', 'automatic_updater'), true)
    ) {
        return false;
    }
    return $allowed;
}, 100, 2);

/* -------------------------------------------------------------------------
 * Change log: plugins, themes, core, users, key settings and published content.
 * ---------------------------------------------------------------------- */

// Entries are collected in memory and written once at the end of the request,
// so bulk actions (imports, mass updates) cost one database write, not hundreds.
$GLOBALS['infonits_site_agent_log_buffer'] = array();

function infonits_site_agent_log($type, $text) {
    if (count($GLOBALS['infonits_site_agent_log_buffer']) >= 100) {
        return;
    }
    if (empty($GLOBALS['infonits_site_agent_log_buffer'])) {
        add_action('shutdown', 'infonits_site_agent_flush_log', 1);
    }
    if (defined('INFONITS_SITE_AGENT_RUNNING')) {
        $by = 'Website Care';
    } else {
        $user = function_exists('wp_get_current_user') ? wp_get_current_user() : null;
        $by = $user && $user->exists() ? $user->user_login : (wp_doing_cron() ? 'WP-Cron' : 'System');
    }
    $GLOBALS['infonits_site_agent_log_buffer'][] = array(
        'id' => substr(md5(uniqid('', true)), 0, 16),
        'at' => gmdate('c'),
        'type' => substr($type, 0, 40),
        'text' => substr(wp_strip_all_tags((string) $text), 0, 200),
        'user' => substr((string) $by, 0, 60),
    );
}

function infonits_site_agent_flush_log() {
    $buffer = $GLOBALS['infonits_site_agent_log_buffer'];
    $GLOBALS['infonits_site_agent_log_buffer'] = array();
    if (empty($buffer) || infonits_site_agent_token() === '') {
        return; // Nothing is kept while the site is not connected.
    }
    $log = (array) get_option('infonits_site_agent_activity', array());
    update_option('infonits_site_agent_activity', array_slice(array_merge($log, $buffer), -100), false);
}

function infonits_site_agent_plugin_name($file) {
    infonits_site_agent_load_admin_includes();
    $plugins = get_plugins();
    return isset($plugins[$file]['Name']) ? $plugins[$file]['Name'] : $file;
}

add_action('activated_plugin', function ($file) {
    infonits_site_agent_log('plugin', 'Activated plugin ' . infonits_site_agent_plugin_name($file));
});
add_action('deactivated_plugin', function ($file) {
    infonits_site_agent_log('plugin', 'Deactivated plugin ' . infonits_site_agent_plugin_name($file));
});
add_action('delete_plugin', function ($file) {
    infonits_site_agent_log('plugin', 'Deleted plugin ' . infonits_site_agent_plugin_name($file));
});
add_action('delete_theme', function ($slug) {
    infonits_site_agent_log('theme', 'Deleted theme ' . wp_get_theme($slug)->get('Name'));
});
add_action('switch_theme', function ($new_name, $new_theme = null, $old_theme = null) {
    $old = $old_theme instanceof WP_Theme ? $old_theme->get('Name') . ' to ' : '';
    infonits_site_agent_log('theme', 'Switched theme ' . ($old !== '' ? 'from ' . $old : 'to ') . $new_name);
}, 10, 3);

add_action('upgrader_process_complete', function ($upgrader, $extra) {
    if (!is_array($extra) || empty($extra['type'])) {
        return;
    }
    $verb = isset($extra['action']) && $extra['action'] === 'install' ? 'Installed' : 'Updated';
    if ($extra['type'] === 'plugin') {
        $files = !empty($extra['plugins']) ? (array) $extra['plugins'] : (!empty($extra['plugin']) ? array($extra['plugin']) : array());
        if (empty($files) && $verb === 'Installed' && !empty($upgrader->new_plugin_data['Name'])) {
            infonits_site_agent_log('plugin', 'Installed plugin ' . $upgrader->new_plugin_data['Name']);
            return;
        }
        wp_clean_plugins_cache(false);
        infonits_site_agent_load_admin_includes();
        $plugins = get_plugins();
        foreach ($files as $file) {
            $name = isset($plugins[$file]['Name']) ? $plugins[$file]['Name'] : $file;
            $version = isset($plugins[$file]['Version']) ? ' to ' . $plugins[$file]['Version'] : '';
            infonits_site_agent_log('plugin', $verb . ' plugin ' . $name . $version);
        }
    } elseif ($extra['type'] === 'theme') {
        $slugs = !empty($extra['themes']) ? (array) $extra['themes'] : (!empty($extra['theme']) ? array($extra['theme']) : array());
        if (empty($slugs) && $verb === 'Installed' && !empty($upgrader->new_theme_data['Name'])) {
            infonits_site_agent_log('theme', 'Installed theme ' . $upgrader->new_theme_data['Name']);
            return;
        }
        foreach ($slugs as $slug) {
            infonits_site_agent_log('theme', $verb . ' theme ' . wp_get_theme($slug)->get('Name'));
        }
    } elseif ($extra['type'] === 'core') {
        $wp_version = '';
        include ABSPATH . WPINC . '/version.php';
        infonits_site_agent_log('core', 'Updated WordPress to ' . $wp_version);
    }
}, 10, 2);

add_action('user_register', function ($user_id) {
    $user = get_userdata($user_id);
    if ($user) {
        infonits_site_agent_log('user', 'New user ' . $user->user_login . ' (' . implode(', ', $user->roles) . ')');
    }
});
add_action('delete_user', function ($user_id) {
    $user = get_userdata($user_id);
    if ($user) {
        infonits_site_agent_log('user', 'Deleted user ' . $user->user_login);
    }
});
add_action('set_user_role', function ($user_id, $role, $old_roles) {
    if (empty($old_roles)) {
        return; // New users are logged by user_register.
    }
    $user = get_userdata($user_id);
    if ($user) {
        infonits_site_agent_log('user', 'Changed ' . $user->user_login . ' from ' . implode(', ', $old_roles) . ' to ' . $role);
    }
}, 10, 3);
add_action('wp_login', function ($login, $user) {
    if ($user instanceof WP_User && user_can($user, 'manage_options')) {
        infonits_site_agent_log('login', 'Administrator ' . $login . ' signed in');
    }
}, 10, 2);
add_action('wp_login_failed', function () {
    if (infonits_site_agent_token() === '') {
        return;
    }
    $cutoff = time() - DAY_IN_SECONDS;
    $times = array_filter((array) get_option('infonits_site_agent_failed_logins', array()), function ($time) use ($cutoff) {
        return (int) $time > $cutoff;
    });
    // During a password-guessing attack, stop writing once 500 are counted.
    if (count($times) >= 500) {
        return;
    }
    $times[] = time();
    update_option('infonits_site_agent_failed_logins', array_slice(array_values($times), -500), false);
});

add_action('updated_option', function ($option, $old, $value) {
    $watched = array(
        'siteurl' => 'WordPress address',
        'home' => 'Site address',
        'blogname' => 'Site title',
        'admin_email' => 'Administration email',
        'users_can_register' => 'Anyone can register',
        'default_role' => 'New user default role',
        'blog_public' => 'Search engine visibility',
        'permalink_structure' => 'Permalinks',
        'woocommerce_currency' => 'Store currency',
    );
    if (isset($watched[$option])) {
        infonits_site_agent_log('setting', 'Changed setting: ' . $watched[$option]);
    }
}, 10, 3);

add_action('transition_post_status', function ($new, $old, $post) {
    if (!in_array($post->post_type, array('post', 'page', 'product'), true) || $new === $old) {
        return;
    }
    $label = $post->post_type === 'product' ? 'product' : $post->post_type;
    if ($new === 'publish') {
        infonits_site_agent_log('content', 'Published ' . $label . ': ' . get_the_title($post));
    } elseif ($new === 'trash') {
        infonits_site_agent_log('content', 'Trashed ' . $label . ': ' . get_the_title($post));
    }
}, 10, 3);

function infonits_site_agent_failed_logins() {
    $cutoff = time() - DAY_IN_SECONDS;
    return count(array_filter((array) get_option('infonits_site_agent_failed_logins', array()), function ($time) use ($cutoff) {
        return (int) $time > $cutoff;
    }));
}

/* -------------------------------------------------------------------------
 * PHP errors: fatal errors caught on shutdown, plus the tail of the error log.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_error_entry($level, $message, $file, $line, $time) {
    $root = wp_normalize_path(ABSPATH);
    $message = (string) $message;
    $cut = strpos($message, 'Stack trace');
    if ($cut !== false) {
        $message = substr($message, 0, $cut);
    }
    $message = trim(preg_replace('/\s+in\s+\S+(?: on line |:)\d+\s*$/', '', trim($message)));
    $message = str_replace($root, '', wp_normalize_path($message));
    $file = str_replace($root, '', wp_normalize_path((string) $file));
    return array(
        'id' => substr(md5($level . $file . $line . $message), 0, 16),
        'level' => $level,
        'message' => substr($message, 0, 300),
        'file' => substr($file, 0, 200),
        'line' => (int) $line,
        'count' => 1,
        'lastAt' => gmdate('c', (int) $time),
    );
}

function infonits_site_agent_catch_fatal() {
    $error = error_get_last();
    $fatal = array(E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR, E_RECOVERABLE_ERROR);
    if (!$error || !in_array($error['type'], $fatal, true) || !function_exists('get_option')) {
        return;
    }
    try {
        infonits_site_agent_store_fatal($error);
    } catch (Throwable $ignored) {
        // Recording an error must never cause another one.
    }
}

function infonits_site_agent_store_fatal($error) {
    if (infonits_site_agent_token() === '') {
        return;
    }
    $entry = infonits_site_agent_error_entry('Fatal', $error['message'], $error['file'], $error['line'], time());
    $stored = (array) get_option('infonits_site_agent_errors', array());
    if (isset($stored[$entry['id']])) {
        $stored[$entry['id']]['count']++;
        $stored[$entry['id']]['lastAt'] = $entry['lastAt'];
    } else {
        $stored[$entry['id']] = $entry;
    }
    uasort($stored, function ($a, $b) {
        return strcmp($b['lastAt'], $a['lastAt']);
    });
    update_option('infonits_site_agent_errors', array_slice($stored, 0, 30, true), false);
}
register_shutdown_function('infonits_site_agent_catch_fatal');

function infonits_site_agent_log_path() {
    $ini = (string) ini_get('error_log');
    if ($ini !== '' && $ini !== 'syslog' && @is_readable($ini)) {
        return $ini;
    }
    $default = WP_CONTENT_DIR . '/debug.log';
    return @is_readable($default) ? $default : '';
}

function infonits_site_agent_errors() {
    $map = (array) get_option('infonits_site_agent_errors', array());
    $cleared = (int) get_option('infonits_site_agent_errors_cleared', 0);
    $path = infonits_site_agent_log_path();
    if ($path !== '') {
        $size = (int) @filesize($path);
        $handle = $size > 0 ? @fopen($path, 'rb') : false;
        if ($handle) {
            fseek($handle, max(0, $size - 65536));
            $chunk = (string) fread($handle, 65536);
            fclose($handle);
            foreach (explode("\n", $chunk) as $line) {
                if (!preg_match('/^\[([^\]]+)\]\s+PHP (Fatal error|Parse error|Recoverable fatal error|Warning):\s+(.*)$/', trim($line), $match)) {
                    continue;
                }
                $time = strtotime($match[1]);
                if (!$time || $time < $cleared) {
                    continue;
                }
                $file = '';
                $number = 0;
                if (preg_match('/ in (\S+?)(?: on line |:)(\d+)/', $match[3], $where)) {
                    $file = $where[1];
                    $number = (int) $where[2];
                }
                $level = $match[2] === 'Warning' ? 'Warning' : 'Fatal';
                $entry = infonits_site_agent_error_entry($level, $match[3], $file, $number, $time);
                if (isset($map[$entry['id']])) {
                    $map[$entry['id']]['count']++;
                    if ($entry['lastAt'] > $map[$entry['id']]['lastAt']) {
                        $map[$entry['id']]['lastAt'] = $entry['lastAt'];
                    }
                } else {
                    $map[$entry['id']] = $entry;
                }
            }
        }
    }
    $list = array_values($map);
    usort($list, function ($a, $b) {
        return strcmp($b['lastAt'], $a['lastAt']);
    });
    return array_slice($list, 0, 25);
}

/* -------------------------------------------------------------------------
 * WooCommerce summary: last order, orders and revenue per day for 30 days.
 * Totals only, never customer details.
 * ---------------------------------------------------------------------- */

function infonits_site_agent_shop() {
    if (!function_exists('wc_get_orders') || !function_exists('get_woocommerce_currency')) {
        return null;
    }
    $cached = get_transient('infonits_site_agent_shop');
    if (is_array($cached)) {
        return $cached;
    }
    try {
        $shop = infonits_site_agent_build_shop();
    } catch (Throwable $error) {
        return null; // A store problem must never stop the health report.
    }
    // Recount every 30 minutes at most, so busy stores are not queried on every report.
    set_transient('infonits_site_agent_shop', $shop, 30 * MINUTE_IN_SECONDS);
    return $shop;
}

function infonits_site_agent_build_shop() {
    global $wpdb;
    $days = array();
    for ($i = 29; $i >= 0; $i--) {
        $date = wp_date('Y-m-d', time() - $i * DAY_IN_SECONDS);
        $days[$date] = array('date' => $date, 'orders' => 0, 'revenue' => 0.0);
    }
    $first = array_key_first($days);
    $truncated = false;

    // Fast path: WooCommerce Analytics keeps one summary row per order (and refund).
    // One grouped query, whatever the store's size.
    $table = $wpdb->prefix . 'wc_order_stats';
    $found = 0;
    if ($wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $table)) === $table) {
        $rows = $wpdb->get_results($wpdb->prepare(
            "SELECT DATE(date_created) AS day, SUM(parent_id = 0) AS orders, SUM(total_sales) AS revenue
             FROM {$table}
             WHERE date_created >= %s
               AND ((parent_id = 0 AND status IN ('wc-processing', 'wc-completed', 'wc-on-hold'))
                 OR (parent_id > 0 AND total_sales < 0))
             GROUP BY DATE(date_created)",
            $first . ' 00:00:00'
        ), ARRAY_A);
        foreach ((array) $rows as $row) {
            if (isset($days[$row['day']])) {
                $days[$row['day']]['orders'] = (int) $row['orders'];
                $days[$row['day']]['revenue'] = (float) $row['revenue'];
                $found += (int) $row['orders'];
            }
        }
    }

    // Fallback when Analytics is off or not imported yet: read orders in small pages.
    if ($found === 0) {
        $start = strtotime($first . ' 00:00:00 ' . wp_timezone_string());
        for ($page = 1; $page <= 5; $page++) {
            $orders = wc_get_orders(array(
                'type' => 'shop_order',
                'limit' => 100,
                'paged' => $page,
                'status' => array('processing', 'completed', 'on-hold'),
                'date_created' => '>=' . ($start ? $start : time() - 30 * DAY_IN_SECONDS),
            ));
            foreach ((array) $orders as $order) {
                $created = $order->get_date_created();
                $key = $created ? wp_date('Y-m-d', $created->getTimestamp()) : '';
                if (isset($days[$key])) {
                    $days[$key]['orders']++;
                    $days[$key]['revenue'] += (float) $order->get_total() - (float) $order->get_total_refunded();
                }
            }
            $count = count((array) $orders);
            unset($orders);
            if ($count < 100) {
                break;
            }
            $truncated = $page === 5;
        }
    }
    foreach ($days as $key => $day) {
        $days[$key]['revenue'] = round($day['revenue'], 2);
    }

    $last = wc_get_orders(array('type' => 'shop_order', 'limit' => 1, 'orderby' => 'date', 'order' => 'DESC'));
    $last_at = '';
    if (!empty($last) && $last[0]->get_date_created()) {
        $last_at = gmdate('c', $last[0]->get_date_created()->getTimestamp());
    }
    return array(
        'currency' => substr((string) get_woocommerce_currency(), 0, 10),
        'lastOrderAt' => $last_at,
        'processing' => function_exists('wc_orders_count') ? (int) wc_orders_count('processing') : 0,
        'truncated' => $truncated,
        'daily' => array_values($days),
    );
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

function infonits_site_agent_update_plugin($file, $refresh = true) {
    infonits_site_agent_upgrader_includes();
    $installed = get_plugins();
    if (!isset($installed[$file])) {
        return array('ok' => false, 'message' => 'Plugin is not installed.');
    }
    if ($refresh) {
        wp_update_plugins();
    }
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
    if (!defined('INFONITS_SITE_AGENT_RUNNING')) {
        define('INFONITS_SITE_AGENT_RUNNING', true);
    }
    switch ($type) {
        case 'lock_updates':
        case 'unlock_updates':
            update_option('infonits_site_agent_update_lock', $type === 'lock_updates' ? '1' : '0', false);
            infonits_site_agent_log('setting', $type === 'lock_updates' ? 'Update lock turned on' : 'Update lock turned off');
            return array('ok' => true, 'message' => $type === 'lock_updates' ? 'Updates are locked.' : 'Updates are unlocked.');
        case 'clear_errors':
            delete_option('infonits_site_agent_errors');
            update_option('infonits_site_agent_errors_cleared', time(), false);
            return array('ok' => true, 'message' => 'Error list cleared.');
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
                $result = infonits_site_agent_update_plugin($file, false);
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
    try {
        $commands = infonits_site_agent_post();
    } catch (Throwable $error) {
        update_option('infonits_site_agent_last_error', 'Report failed: ' . substr($error->getMessage(), 0, 200), false);
        return new WP_Error('infonits_report_failed', $error->getMessage());
    }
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
        <p>Reports WordPress, PHP, plugin and theme versions, available updates, a change log, PHP errors and (for WooCommerce) daily order totals to Infonits Website Care every 15 minutes. It never sends passwords, customer details or database content.</p>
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
                <tr><td><strong>Update lock</strong></td><td><?php echo infonits_site_agent_locked() ? 'On: automatic and wp-admin updates are stopped' : 'Off'; ?></td></tr>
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
                    Allow Website Care to update plugins and themes, change auto-updates and lock updates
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
