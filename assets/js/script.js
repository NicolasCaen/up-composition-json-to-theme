( function( wp ) {
	console.log( 'UP CJT: Script execution started' );
	
	wp.domReady( function() {
		console.log( 'UP CJT: domReady fired' );
		
		const { registerPlugin } = wp.plugins;
		
		// Tentative de récupération des composants UI depuis plusieurs sources
		const PluginSidebar = wp.editPost?.PluginSidebar || wp.editSite?.PluginSidebar || wp.editor?.PluginSidebar;
		const PluginMoreMenuItem = wp.editPost?.PluginMoreMenuItem || wp.editSite?.PluginMoreMenuItem || wp.editor?.PluginMoreMenuItem;
		
		console.log( 'UP CJT: Components detection:', {
			'wp.editPost': typeof wp.editPost,
			'wp.editSite': typeof wp.editSite,
			'wp.editor': typeof wp.editor,
			'PluginSidebar found': !!PluginSidebar,
			'PluginMoreMenuItem found': !!PluginMoreMenuItem
		} );
		
		const { useSelect, dispatch } = wp.data;
		const { __ } = wp.i18n;
		const { createElement, useState, Fragment } = wp.element;
		const { Button, PanelBody, PanelRow, Spinner } = wp.components;
		const apiFetch = wp.apiFetch;

		if ( ! PluginSidebar && ! PluginMoreMenuItem ) {
			console.error( 'UP CJT: CRITICAL - No UI Components found. Aborting.' );
			return;
		}

		// DEBUG: Notification de chargement
		dispatch( 'core/notices' ).createNotice(
			'info',
			'UP CJT Plugin chargé. Regardez dans la barre d\'outils (icône téléchargement) ou le menu Options.',
			{ isDismissible: true, type: 'snackbar' }
		);

		const SavePatternToThemeComponent = () => {
			const [ isSaving, setIsSaving ] = useState( false );
			const [ lastSave, setLastSave ] = useState( null );

			// Utilisation de useSelect pour la réactivité (crucial !)
			const { postType, isSiteEditor, currentPostId } = useSelect( ( select ) => {
				let type = null;
				let siteEditor = false;
				let id = null;

				// Store 'core/editor' (devrait être présent grâce à la dépendance wp-editor)
				const editorStore = select( 'core/editor' );
				const editSiteStore = select( 'core/edit-site' );

				// 1. Essai via core/editor (Standard & Recommandé pour FSE > 6.8)
				if ( editorStore ) {
					try {
						type = editorStore.getCurrentPostType();
						id = editorStore.getCurrentPostId();
					} catch (e) {
						// console.log('UP CJT: Error accessing core/editor', e);
					}
				}

				// 2. Fallback pour les anciennes versions ou contextes spécifiques du Site Editor
				// Seulement si on n'a pas trouvé le type via core/editor
				if ( ! type && editSiteStore ) {
					try {
						// Vérification pour éviter le warning de dépréciation si possible
						// On ne l'appelle que si on est sûr de ne pas avoir eu l'info avant
						if ( editSiteStore.getEditedPostType ) {
							type = editSiteStore.getEditedPostType();
						}
						if ( editSiteStore.getEditedPostId ) {
							id = editSiteStore.getEditedPostId();
						}
						if ( type ) siteEditor = true;
					} catch (e) {}
				}
				
				// Détection si on est dans le site editor (même si on a eu les infos via core/editor)
				// Le store edit-site est-il présent ?
				if ( editSiteStore ) {
					siteEditor = true;
				}

				return {
					postType: type,
					isSiteEditor: siteEditor,
					currentPostId: id
				};
			}, [] );
			
			// Si ce n'est pas un pattern (wp_block), on n'affiche rien
			// DEBUG: On commente cette vérification pour voir si le bouton s'affiche sur les articles normaux
			/*
			if ( postType !== 'wp_block' ) {
				return null;
			}
			*/
			console.log( 'UP CJT: Rendering component. PostType:', postType );

			const handleSave = async () => {
				setIsSaving( true );
				setLastSave( null );
				
				try {
					const { select } = wp.data;
					let title, slug, excerpt, content;
					
					// Récupération des données
					const editorStore = select( 'core/editor' );
					if ( editorStore ) {
						title = editorStore.getEditedPostAttribute( 'title' );
						slug = editorStore.getEditedPostAttribute( 'slug' );
						excerpt = editorStore.getEditedPostAttribute( 'excerpt' );
						content = editorStore.getEditedPostContent();
					}

					if ( isSiteEditor ) {
						if ( ! slug && select( 'core/edit-site' )?.getEditedPostAttribute ) {
							slug = select( 'core/edit-site' ).getEditedPostAttribute( 'slug' );
						}
						if ( ! content && currentPostId ) {
							const record = select( 'core' ).getEditedEntityRecord( 'postType', 'wp_block', currentPostId );
							if ( record ) {
								content = record.content;
								if ( typeof content === 'function' ) content = content();
								else if ( typeof content === 'object' && content.raw ) content = content.raw;
							}
						}
					}
					
					console.log( 'UP CJT: Saving pattern', { title, slug } );

					if ( ! title && ! slug ) {
						throw new Error( 'Titre ou slug introuvable.' );
					}

					// Construction de l'objet JSON du pattern
					const patternData = {
						title: title,
						slug: slug,
						description: excerpt || '',
						content: content,
					};

					// Appel API
					const response = await apiFetch( {
						path: '/up-cjt/v1/save-pattern',
						method: 'POST',
						data: {
							title: slug || title,
							rawData: patternData,
							content: content
						},
					} );

					const successMsg = __( 'Enregistré : ', 'up-cjt' ) + response.file;
					setLastSave( successMsg );

					dispatch( 'core/notices' ).createNotice(
						'success',
						__( 'Pattern enregistré dans le thème avec succès !', 'up-cjt' ),
						{ isDismissible: true }
					);

				} catch ( error ) {
					console.error( error );
					dispatch( 'core/notices' ).createNotice(
						'error',
						__( 'Erreur : ', 'up-cjt' ) + ( error.message || '' ),
						{ isDismissible: true }
					);
				} finally {
					setIsSaving( false );
				}
			};

			// Contenu du Sidebar
			const sidebarContent = createElement(
				PanelBody,
				{},
				createElement( PanelRow, {}, 
					__( 'Enregistrez cette composition en tant que fichier JSON dans votre thème actif.', 'up-cjt' )
				),
				createElement( PanelRow, { className: 'components-panel__row--custom-button' },
					createElement( Button, {
						variant: 'primary',
						onClick: handleSave,
						disabled: isSaving,
						isBusy: isSaving,
						style: { width: '100%', justifyContent: 'center' }
					}, isSaving ? __( 'Enregistrement...', 'up-cjt' ) : __( 'Sauvegarder dans le thème', 'up-cjt' ) )
				),
				lastSave && createElement( PanelRow, {}, 
					createElement( 'div', { style: { fontSize: '12px', color: '#444', marginTop: '10px' } }, lastSave )
				)
			);

			return createElement( Fragment, {},
				// 1. Sidebar (Icone dans la toolbar)
				PluginSidebar ? createElement( PluginSidebar, {
					name: 'up-cjt-sidebar',
					title: 'Export Thème',
					icon: 'download',
				}, sidebarContent ) : null,

				// 2. Menu Item (Backup dans le menu options)
				PluginMoreMenuItem ? createElement( PluginMoreMenuItem, {
					icon: 'download',
					onClick: handleSave,
					disabled: isSaving,
				}, __( 'Enregistrer dans le thème (JSON)', 'up-cjt' ) ) : null
			);
		};

		registerPlugin( 'up-cjt-export', {
			render: SavePatternToThemeComponent,
			icon: 'download',
		} );
		
		console.log( 'UP CJT: Plugin registered' );
	} );
} )( window.wp );
