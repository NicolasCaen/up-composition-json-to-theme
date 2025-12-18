<?php
/**
 * Plugin Name: UP Composition JSON to Theme
 * Description: Ajoute une fonctionnalité pour enregistrer les patterns (compositions) en JSON directement dans le dossier du thème active.
 * Version: 0.1.2
 * Author: GEHIN Nicolas
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Définir les constantes du plugin
define( 'UP_CJT_VERSION', '0.1.2' );
define( 'UP_CJT_PATH', plugin_dir_path( __FILE__ ) );
define( 'UP_CJT_URL', plugin_dir_url( __FILE__ ) );

/**
 * Chargement des scripts et styles
 */
function up_cjt_enqueue_assets() {
	// On charge le script uniquement dans l'admin et le site editor
	// On cible l'éditeur de site et l'éditeur de widgets/posts si nécessaire
	wp_enqueue_script(
		'up-cjt-script',
		UP_CJT_URL . 'assets/js/script.js',
		array( 'wp-plugins', 'wp-element', 'wp-components', 'wp-data', 'wp-core-data', 'wp-api-fetch', 'wp-i18n', 'wp-notices', 'wp-url', 'wp-editor' ),
		time(), // Force cache busting
		true
	);
	
	// Passer des données au script JS
	wp_localize_script( 'up-cjt-script', 'upCjtSettings', array(
		'nonce' => wp_create_nonce( 'wp_rest' ),
		'apiUrl' => rest_url( 'up-cjt/v1/save-pattern' ),
	) );
}
add_action( 'enqueue_block_editor_assets', 'up_cjt_enqueue_assets' );

/**
 * Enregistrement de l'endpoint REST API
 */
function up_cjt_register_rest_route() {
	register_rest_route( 'up-cjt/v1', '/save-pattern', array(
		'methods'  => 'POST',
		'callback' => 'up_cjt_handle_save_pattern',
		'permission_callback' => function() {
			return current_user_can( 'edit_theme_options' );
		},
	) );
}
add_action( 'rest_api_init', 'up_cjt_register_rest_route' );

/**
 * Handler pour la sauvegarde du pattern
 */
function up_cjt_handle_save_pattern( $request ) {
	$params = $request->get_json_params();
	
	if ( empty( $params['title'] ) ) {
		return new WP_Error( 'missing_params', 'Titre manquant', array( 'status' => 400 ) );
	}

	$title = sanitize_title( $params['title'] );
    
    // On formate le JSON proprement
    // rawData devrait contenir l'objet complet du pattern tel que WordPress l'exporte
    $json_content = json_encode( $params['rawData'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
    
	// Chemin vers le dossier patterns_json du thème actif
	$theme_dir = get_stylesheet_directory();
	$target_dir = $theme_dir . '/patterns_json';
	
	if ( ! file_exists( $target_dir ) ) {
		if ( ! mkdir( $target_dir, 0755, true ) ) {
			return new WP_Error( 'cant_create_dir', 'Impossible de créer le dossier patterns_json', array( 'status' => 500 ) );
		}
	}
	
	$file_path = $target_dir . '/' . $title . '.json';
	
	if ( false === file_put_contents( $file_path, $json_content ) ) {
		return new WP_Error( 'cant_write_file', 'Impossible d\'écrire le fichier', array( 'status' => 500 ) );
	}
	
	return rest_ensure_response( array(
		'success' => true,
		'message' => 'Pattern sauvegardé avec succès dans ' . basename( $theme_dir ) . '/patterns_json/' . basename( $file_path ),
		'file' => $file_path
	) );
}
