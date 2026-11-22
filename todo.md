# FRI2PLAN React Native - TODO

## Requêtes / heures — Preview uniquement, 19 novembre 2026 à 23 h 34
- [x] Accord utilisateur : préparer le correctif d'heure Preview seulement. Aucun commit/push/Railway/OTA/DDL/DB/Production à cette étape. Participants et refonte des pickers séparés.
- [x] Deux clones propres via gh puis fetch : mobile f12f698443215a4c89670e9169b962a55b97293f ; serveur 37cc9115dc45493274bf648c192868b04a94ec75. Branches locales preview/fix-request-event-hours, correctifs Refus/ICS/performance/Points/Notes conservés.
- [x] Résultat acquis : refus demande 1 validé en DEV sur Android par UI/SQL (rejected, événement 60001 absent, liens zéro), acceptation suivante confirmée côté UI chez les deux comptes sur un seul téléphone. Réception simultanée et IDs SQL à l'acceptation non prouvés. Android f12f698 publié, iOS et Production non autorisés.
- [x] Défaut heure reproduit hors ligne : route Requêtes stocke Date en UTC sans suffixe puis UI/Calendrier isUtc0 la lisent locale. Zurich 27 novembre 10 h devient 9 h ; juillet 10 h devient 8 h. Production soupçonnée, pas inspectée.
- [x] Baselines pristine avec sources sœurs de lecture : serveur 230/230 sur 20 fichiers ; mobile 489 réussis sur 64 fichiers et quatre échecs préexistants (onboarding, invitation, garde Notes). Ne pas les corriger dans ce chantier.
- [x] Contrat date UTC explicite des Requêtes en ISO Z ; helper mobile dédié robuste ISO/SQL/Date/offset/null, cartes et détail, date/heure création rapide visible ; Date locale du formulaire et minutes inchangées. Aucun +1 h fixe, aucune modification du toDbDate partagé ou du picker.
- [x] Nouveaux événements liés isUtc1 ; anciens liens projetés à la lecture uniquement avec preuve canonique unique, auteur/cercle/date identiques, pointeur cohérent, sans import/mapping/récurrence/endDate ajouté. Même preuve au rappel direct DB, aucun UPDATE ou recalage global. Legacy eventId seul reste brut ; IN bornés à 100 IDs, nombre/ordre conservés, pas de N+1 par événement.
- [x] 229 nouveaux tests réels helpers/handlers/Drizzle mémoire (135 mobile, 94 serveur) : hiver/été/autres fuseaux/franchissement jour/minutes/offsets/UTC explicite ; liens sûrs/exclusions, données physiques inchangées, mêmes instants et dédoublonnage des rappels. Pas de TiDB/appareil/export externe live à cette étape ; CalendarScreen/parser/récurrence inchangés.
- [x] Secondes copies contrôlées/appliquées et régressions comparées : serveur 324/324 sur 23 fichiers ; mobile ciblé 612/612 sur 62 fichiers, full 624 réussis + exactement les mêmes quatre échecs préexistants. Bundle serveur réussi (deux warnings préexistants), diff checks réussis, aucun ancien test modifié.
- [x] Exports Android puis iOS séparés DEV/cache vidé/--no-bytecode réussis ; API tRPC DEV présente et Production absente dans les deux bundles. Patches finaux recontrôlés avant livraison sur nouvelles copies propres, fichiers livrés identiques aux tests/exports, fichiers protégés inchangés. Aucune publication ou donnée modifiée.
- [ ] Revalider Windows puis accord distinct avant serveur DEV et Android Preview ; test 10 h et minutes conservées sur Android réel, sources externes inchangées. Aucune publication iOS ou Production implicite.
- [ ] Participants backlog : rendre visibles les personnes concernées par un événement issu d'une Requête, auteur distinct et non sélectionné automatiquement, avatars, résumé/rappels réservés aux participants. Une notification par événement/personne ; Rappel création/modification cohérent. Ne pas intégrer ce chantier au correctif de sérialisation.

## Requêtes / Calendrier — correctif Preview autorisé, 19 novembre 2026
- [x] Bases Windows/GitHub confirmées : mobile cc7d3ba0f09f6186af96d3ad30ab7847a712ff50 ; serveur 54a81de6b7d2d89af202660302d19b6a279fadf7. La branche Windows serveur s'appelle Notes mais contient Points ; préserver son fichier non suivi « how ... ».
- [x] Deux clones GitHub propres puis fetch, deux audits lecture seule. Refus normal : demande conservée en rejected, événement lié supprimé. Mobile : cache events non réconcilié, fiches snapshots périmées, rollback global NOT_FOUND pouvant réintroduire l'événement. Serveur : lien/asymétrie/atomicité et contrôle admin à renforcer.
- [x] Autorisation utilisateur « correctif » du 19 novembre à 10 h 35 pour préparation serveur + mobile seulement. Branches locales preview/fix-request-calendar-refusal sur bases exactes ; aucun commit/push/OTA/DDL/DB à cette étape.
- [x] Baselines sur secondes copies pristine : serveur 167/167 sur 19 fichiers mjs isolés ; mobile 342 tests réussis et quatre assertions préexistantes en échec (onboarding, invitation, import Notes). Sources sœurs des tests fournies par alias de validation, pas par modification de tests/app. Ne pas corriger ces quatre assertions dans ce chantier.
- [x] Serveur : création demande/événement et décision atomiques, admin actif du bon cercle, idempotence même décision, conflit décision opposée, cleanup réellement lié/scoped, ancien eventId vérifié et fail-closed si lien ambigu/privé/importé/récurrent. Effets et notifications existantes après commit seulement ; champs WebSocket historiques conservés, aucun nouveau push métier ni DDL.
- [x] Mobile : relecture ciblée Requêtes/Calendrier/badges après mutation, retrait local des seuls liens confirmés, fiches dérivées de données courantes, NOT_FOUND sans réinjection de l'événement ni erreur générique répétée, rollback d'objet non global. Garde de scope et de démontage pour ignorer les callbacks tardifs ; Calendrier intime de l'auteur multicercles préservé, pas de refetch à chaque date/semaine.
- [x] Destinataire / cohérence : déclencheur request-specific effectivement monté auprès du navigateur post-gates, réception/tap/foreground/reconnexion ciblés, sans réécriture push/navigation. Sans transport livré ni transition, aucune garantie instantanée distante ; le swipe d'entrée n'ajoute pas de relecture garantie.
- [x] Tests des vrais helpers/handlers et callers authentifiés avec SQL Drizzle sur SQLite mémoire : scopes, droits admin, transactions/rollback, relances/concurrence simulée, anciens liens, fiches, NOT_FOUND, erreurs transport, changement A→B et unmount. Les mocks et SQLite ne prouvent pas les locks TiDB ou le comportement appareil.
- [x] Exports Android puis iOS séparés vers DEV/cache vidé/--no-bytecode réussis : API tRPC DEV présente, Production absente dans les deux bundles. Patches finaux contrôlés par git apply --check sur nouvelles copies propres et intégrité code/tests/export ; bundle serveur et diff-check validés. Aucun commit/push/OTA/DB. Les anciennes URLs REST Google restent inchangées, leur isolation n'est pas validée ici.
- [x] Validation finale sur copies : 230/230 serveur sur 20 fichiers (63 nouveaux), 477/477 mobile ciblés sur 60 fichiers dont 147 nouveaux ; full mobile 489 réussis et les mêmes quatre échecs de base, aucune nouvelle régression. Bundle serveur réussi avec deux warnings préexistants. Quatre gardes structurelles de tests adaptées sans réparer onboarding/Notes/invitations de base.
- [x] Verrou origine transport : create/review/delete épinglent familyId et expectedUserId du clic ; serveur refuse acteur/header/cercle incohérent avant écriture, onMutate annule contexte périmé avant HTTP. Headers/auth globaux inchangés. Serveur Preview corrigé AVANT mobile pour validation réelle ; anciens callers sans champs restent compatibles mais non épinglés.
- [ ] Revalider sous Windows puis tester en DEV réel seulement après accord de publication distinct : Jack demandeur/Alexandre admin dans Test ; historique refusé conservé, événement absent sans Actualiser chez décideur/destinataire et IDs bien liés. Préserver Notes, Points, sessions, swipe, performance, récurrences et ICS déjà validés.
- [ ] Requêtes / autorisations ciblées : conserver dans ce patch la politique actuelle de cible admin et d'admin auteur, sans nouvelle règle implicite ; un éventuel changement de politique demande cadrage distinct.
- [x] Calendrier / ICS acquis : cc7d3ba Android Preview publié et import fichier validé ; abonnement 1 URL ICS, resynchronisation sans doublon et mise à jour v2 de A sans recréation ni Actualiser validés le 19 novembre. IDs 30001/30003/30005 préservés ; aucune nouvelle OTA pour ce test. Checkpoint : /home/ubuntu/fri2plan-ics-import-fix-20261112/checkpoint-abonnement-ics-preview-20261119.md.
- [ ] Intégrations / validations externes : Google isolation DEV, sync périodique, contenu modifié à URL identique et charge active restent ouverts et séparés. ICS cc7d3ba non publié/validé sur iOS ; Production non autorisée. Ne pas mélanger Participants, Budget, Tâches communes ou suppression de cercle au correctif actuel.

## Import ICS — correctif de résultat, Preview uniquement, 12 novembre 2026
- [x] Autorisation utilisateur : préparer uniquement le correctif mobile Preview. Clone GitHub propre puis fetch ; base publiée e27e2e62ec6f7edfd2723034d846463b96efddbc, branche locale preview/fix-ics-import-result. Aucun commit/push/OTA/DB à cette étape.
- [x] État Calendrier courant : e27e2e6 publié le 10 novembre en Preview Android et iOS, runtime 1.1.7, groupe d57278a3-a6f7-4398-9e15-eff57e659afa. Android utilisateur : réactif dès l'ouverture, cartes aux bonnes dates ; sources externes avec synchronisation active et iOS appareil non validés. Production non autorisée.
- [x] Diagnostic DEV : fichier de trois événements [ICS-DEV-20261112] lu et importé sous Jack (60001), Test (1). Lecture utilisateur : ids 605/607/609, UID ICS et horaires 09:00/10:00/11:00 conservés ; événements également visibles dans l'application malgré « Impossible d'importer le fichier ».
- [x] Erreur reproduite hors ligne avec le vrai createTRPCReact : appel direct notifications.createForSelf.mutate invalide (TypeError hooks[lastArg] is not a function). Erreur après insertion capturée par le catch global, d'où le faux échec.
- [x] Baseline pristine e27e2e6 : 306 tests réussis, quatre assertions préexistantes en échec et une suite serveur-relative indisponible (cinq fichiers). Ne pas intégrer ces autres sujets au patch.
- [x] Correctif minimal : hook createForSelf.useMutation, notification groupée non bloquante/non fatale, refetch utile indépendant du résultat, comptages importés/échoués fidèles, messages traduits dans les cinq langues et spinner nettoyé.
- [x] 33 tests du vrai handler extrait : succès complet, notification qui lève/rejette/reste en attente, refetch qui échoue, import partiel/totalement rejeté, vide, annulation, lecture invalide et cinq langues. Ce n'est pas un montage UI Android.
- [x] Patch appliqué après git apply --check à une seconde copie propre. Régressions ciblées : 327/327 réussies sur 57 fichiers. Suite complète : 339 réussis, mêmes quatre assertions en échec et même suite indisponible que la baseline, aucune nouvelle régression. git diff --check réussi.
- [x] Exports Android puis iOS séparés DEV/cache vidé/--no-bytecode réussis ; aucun changement de manifeste ou lockfile. Contrôle tRPC DEV présent/Production absent, pas une validation des anciennes URLs REST Google.
- [ ] Revalider sous Windows puis publication Android Preview seulement après accord distinct. Préserver parser/dates/UID/récurrences externes, calendarViewModel, gestes Dashboard, sessions, Notes, Points, Google, API, serveur, runtime/builds.
- [ ] Préférence utilisateur pour import/abonnement : nettoyage de l'environnement DEV après corrections avant retest. Confirmer le scope et le payload avant tout SQL destructif ; ne pas purger implicitement comptes, cercles, Notes, Points ou Production. Aucune donnée supprimée pendant la préparation.
- [ ] Après import fiable, tester abonnement URL ICS fictif avec sync réelle dans DEV fixe https://fri2plan-server-production-f184.up.railway.app/ ; Google reste séparé : start/poll/subscribe codés vers app.fri2plan.ch, isolation DEV à contrôler avant connexion. Pas de connexion personnelle.

## Calendrier — réactivité locale, Preview uniquement, 9 novembre 2026
- [x] Clone propre puis fetch GitHub ; base exacte de la Preview publiée : fe90ce1fb69456386939e2940f5b1205e74e690f. Branche locale preview/calendar-local-render-performance, aucun commit/push/OTA.
- [x] Deux audits lecture seule : le clic jour et les flèches jour/semaine/mois ne déclenchent pas de requête date ; les recalculs locaux redondants peuvent expliquer l'attente Android, sans profil appareil ni durée native mesurée.
- [x] Préparer seulement CalendarScreen et un helper pur calendarViewModel : dates/entrées stables, index visibles bornés, Mois indépendant de la sélection, index Jour/Semaine partagés, Agenda uniquement actif, détails conditionnés avec fermeture conservée, flèches fonctionnelles.
- [x] Horloge locale minute/minuit/retour AppState et entrée Agenda pour ne pas figer aujourd'hui ou les prochaines occurrences après mémoïsation ; aucun appel réseau ajouté.
- [x] Tests ciblés sur seconde copie : 294/294 réussis sur 56 fichiers, dont 34 nouveaux tests helpers/intégration/callbacks. Sessions, Notes, Points, swipe, sources externes, récurrences, multi-jours, UTC/local/DST et i18n couverts par les régressions ; ce ne sont pas des tests UI Android.
- [x] Suite complète comparée à pristine : 306 tests passent après patch contre 272 avant ; mêmes quatre assertions en échec et même suite serveur-relative indisponible, soit les cinq fichiers préexistants, aucune nouvelle régression. Aucun de ces cinq fichiers corrigé ici.
- [x] Exports Android puis iOS séparés réussis vers DEV, cache vidé et --no-bytecode ; API DEV présente et API Production absente dans chacun des deux bundles. Dépendances existantes copiées physiquement dans la validation pour Metro, aucune installation ni modification de manifeste/lockfile.
- [x] Patch final recontrôlé par git apply --check sur une copie propre et git diff --check ; app.json/runtime/builds/manifests/lockfiles, Dashboard, sessions et moteur eventRecurrence.js préservés. Aucun commit/push/publication.
- [ ] Vérifier la copie Windows et revalider avant toute publication ; Android Preview seulement après accord distinct, puis test réel Android à cache constant et réseau lent/hors ligne. Aucun refresh manuel requis pour naviguer dans les données du cercle déjà chargées.
- [ ] Tester minuit/retour arrière-plan, taps successifs et fin de mois, filtres inchangés, ouverture/fermeture/réouverture des détails, création/édition/suppression et changement de cercle. iOS Preview et Production restent non autorisées.
- [ ] Hors périmètre : participants, suppression de cercle, fraîcheur réseau générale, warmup/rollbacks décrits dans l'audit. Le correctif n'ajoute pas de garantie de synchronisation temps réel.

## Points par cercle — Preview uniquement, 8 novembre 2026
- [x] Bases propres clonées avec gh : mobile 470f6ab, serveur 42b6f97 ; correctifs Notes et session conservés. Branche locale preview/fix-points-family-isolation.
- [x] Notes : isolation et permissions testées par l'utilisateur sur Android et iOS Preview ; reprise historique et déploiement Notes Production toujours en attente. Suivi détaillé /home/ubuntu/fri2plan-notes-isolation-20261105/mobile/todo.md.
- [x] Problème Points confirmé dans le code : createFamily initialise userPoints à 0 ; getUserPoints/getFamilyPoints ajoutent ensuite earnedRewards par userId seul, sans cercle. Un débit du premier cercle peut donc polluer un cercle neuf.
- [x] Analyses serveur/mobile réalisées en lecture seule : reports server-points-analysis.md et mobile-points-test-plan.md. Test naturel retenu : Jack gagne 30 points dans A, demande une récompense 10 validée par Alexandre, puis Jack crée un véritable nouveau cercle B ; A attendu 20 et B attendu 0, sans clamp ni reset.
- [x] SHOW CREATE TABLE userPoints DEV reçu en capture le 8 novembre à 18 h 50 : champs id int auto_increment, userId int NOT NULL, familyId int NOT NULL, totalPoints int NOT NULL, updatedAt timestamp. Pas de clé d'unicité visible dans les lignes affichées avant la fermeture ; fin de ligne CREATE partiellement tronquée, ne pas extrapoler à Production. Capture utilisateur consultée uniquement dans le message, pas avec un outil de lecture d'image.
- [x] Doublons userPoints DEV vérifiés le 8 novembre à 18 h 52 : SELECT GROUP BY userId,familyId HAVING COUNT(*) > 1 retourne « empty set ». Aucune paire dupliquée trouvée ; aucune modification de solde, aucune preuve de contrainte unique ni de compteur présent pour chaque membre/cercle.
- [x] SHOW CREATE TABLE earnedRewards DEV reçu en capture le 8 novembre à 19 h 00 : id auto_increment, userId/rewardId int NOT NULL, taskId nullable, pointsEarned int NOT NULL, earnedAt timestamp ; aucune colonne familyId. Capture visible dans le message seulement, pas rouverte avec un outil.
- [ ] Compter les mouvements earnedRewards DEV avant migration ; si non vide, faire vérifier les rattachements et toute ambiguïté sans reset ni suppression. Vérifier les indexes exacts avant contrainte de paire ; ne pas appliquer l'ancienne migration0080 à COALESCE(...,0) arbitrairement. Aucune migration Points ni donnée de test appliquée à ce stade.
- [x] Divergence repérée : DEV 42b6f97 utilise l'ancien débit compteur+historique ; master GitHub frais cfece18 conserve la correction04b8cec de débit unique. Reprendre cette intégrité ciblée en DEV, sans clobber Notes ni travail Blog de master ; pas de double débit Production affirmé sur la seule base Preview.
- [x] Correctif Points préparé sur bases Notes actuelles, sans cherry-pick c8e20d6 : compteurs distincts, init insert-only sans mutation A, création cercle/points/adhésion transactionnelle avec rollback, ledger et historiques familiaux, débit unique sécurisé. Contrat Notes et session intacts. Candidate additive 0082 de revue seulement, aucune migration appliquée.
- [ ] Tester en DEV le même compte avec gains/débit dans A puis création B : B doit commencer à 0, A conserve son solde et ses historiques. Preview actuelle à 0 : pas besoin de données Production ; utiliser des tâches/récompenses de test.
- [x] Tests SQL locaux : création réelle B, preservation A même négatif, init répétée/concurrente, rollback création, gains/annulations personnelles et partagées atomiques, approbation unique/active/pending, auto-approbation bloquée, historique sans duplication ni attribution NULL arbitraire.
- [x] Validation parent finale locale le 8 novembre à 19 h 20 : serveur 167/167 tests sur 19 fichiers, bundle réussi ; mobile 169/169 tests sur 26 fichiers et exports Android/iOS DEV séparés/cache vidé réussis. Notes, SDK auth, swipe, runtime, manifests/lockfiles préservés ; aucune OTA ou intervention BD.
- [ ] Vérifier/appliquer le schéma seulement après diagnostic complet et accord DEV, puis tester le parcours réel Preview avec lien fixe https://fri2plan-server-production-f184.up.railway.app. Les simulations SQL/cache ne prouvent pas les row locks TiDB ni un test appareil réel.
- [ ] Wizard Family / PP : -150 en Production toujours rapporté. Vérifier la provenance réelle du débit avant toute reprise Production ; ne pas effacer un mouvement ni remettre artificiellement le solde à 0. Aucune modification Production sans accord explicite.
- [ ] Fichiers protégés : runtime 1.1.7, configuration native, lockfiles, swipe Dashboard et contrat Notes. Android/iOS toujours séparés si une OTA est nécessaire.

## Session et cercles — Preview, 4 novembre 2026
- [x] Cloner les bases GitHub propres : mobile 2562b45, serveur 04b8cec.
- [x] Corriger la priorité du Bearer mobile, sans fallback vers un autre compte.
- [x] Tester le serveur : 92 tests passent, dont 37 cas de sécurité avec JWT signés.
- [x] Nettoyer/revalider la session mobile et distinguer erreur de chargement et cercle absent.
- [x] Valider 71 tests mobiles ciblés et exports Android/iOS séparés, runtime inchangé.
- [ ] Vérifier l'isolation API/base DEV avant les tests PP admin / Jack membre de Wizard Family.
- [ ] Tester les sessions périmées et les connexions sur les deux plateformes en Preview.
- [ ] Déployer en Production uniquement après validation Preview et accord explicite.

## Page de connexion
- [x] Ajouter le logo à côté du nom "FRI2PLAN"
- [x] Rendre visible le bouton "S'inscrire" (actuellement caché)
- [x] Implémenter la fonctionnalité "Mot de passe oublié"

## Navigation
- [x] Pas de Bottom Navigation (déjà correct - utilise Drawer Navigator)

## Fonctionnalités à tester
- [ ] Tester l'écran Dashboard
- [ ] Tester l'écran Calendrier
- [ ] Tester l'écran Tâches
- [ ] Tester l'écran Messages
- [ ] Tester l'écran Courses
- [ ] Tester l'écran Notes
- [ ] Tester l'écran Budget
- [ ] Tester l'écran Récompenses
- [ ] Tester l'écran Membres

## Fonctionnalités manquantes
- [ ] Stripe (paiements)
- [ ] Notifications push
- [ ] Import/Export Outlook/Google
- [ ] Paramètres avancés
- [ ] Gestion des rôles (admin/parent/enfant)
- [ ] Approbation des demandes enfants

## Inscription et Mot de passe oublié
- [x] Analyser le processus d'inscription dans l'app web
- [x] Analyser le processus de mot de passe oublié dans l'app web
- [x] Créer l'écran RegisterScreen avec formulaire complet
- [x] Créer l'écran ForgotPasswordScreen avec formulaire complet
- [x] Connecter RegisterScreen aux routes tRPC
- [x] Connecter ForgotPasswordScreen aux routes tRPC
- [ ] Tester le processus d'inscription complet
- [ ] Tester le processus de récupération de mot de passe

## Mode immersif Android
- [x] Configurer app.json pour cacher la barre de navigation en mode immersif

## Design de la page de connexion (style app web)
- [x] Refaire LoginScreen avec card sombre (#1f2937 ou plus foncé)
- [x] Ajouter bouton rose/magenta pour "Se connecter" (au lieu de violet)
- [x] Ajouter checkbox "Se souvenir de moi"
- [x] Centrer le logo en haut de la card (pas dans le header)
- [x] Ajouter description "Connectez-vous à votre compte Fri2Plan - Votre agenda familial"
- [x] Mettre à jour RegisterScreen avec le même design
- [x] Mettre à jour ForgotPasswordScreen avec le même design

## PRIORITÉS ACTUELLES (ordre d'implémentation)

### Priorité 1 : Copier le design de la page d'accueil (Dashboard)
- [x] Créer DashboardScreen.tsx avec structure complète
- [x] Implémenter le header avec avatar, nom, famille
- [x] Créer DashboardFavorites component (barre de favoris)
- [x] Créer PendingRequestsWidget (demandes en attente pour admins)
- [x] Créer DailySummaryWidget (résumé quotidien)
- [x] Créer UpcomingBirthdaysWidget (prochains anniversaires)
- [x] Intégrer tRPC pour récupérer les données réelles
- [ ] Tester l'affichage avec données de la BD

### Priorité 2 : Fixer le mode immersif
- [x] Ajouter expo-navigation-bar
- [ ] Tester une autre approche si nécessaire (le swipe ne fonctionne pas)

### Priorité 3 : Traduction EN/FR
- [ ] Implémenter react-i18next
- [ ] Créer fichiers de traduction (fr.json, en.json)
- [ ] Ajouter détection automatique de la langue

### Priorité 4 : OAuth natif
- [ ] Configuration Google Sign-In
- [ ] Configuration Apple Auth
- [ ] Configuration Microsoft Auth


## Navigation par swipe (nouvelle demande)
- [x] Implémenter navigation circulaire par swipe gauche/droite entre les écrans
- [x] Swipe gauche → écran suivant
- [x] Swipe droite → écran précédent
- [x] Navigation circulaire (après le dernier écran, retour au premier)
- [x] Garder le header fixe pendant les transitions
- [x] Animation de transition fluide
- [x] Coexistence avec le Drawer (menu hamburger)


## Priorité 3 : Traduction EN/FR (terminé)
- [x] Installer i18next et react-i18next
- [x] Créer fichiers de traduction (locales/fr.json, locales/en.json)
- [x] Créer configuration i18n (i18n.ts)
- [x] Détecter automatiquement la langue du téléphone
- [x] Créer traductions complètes (auth, navigation, dashboard, etc.)
- [x] Ajouter sélecteur de langue dans SettingsScreen avec modal
- [x] Sauvegarder la préférence de langue dans AsyncStorage
- [x] Changement de langue en temps réel fonctionnel


## Ajout de l'Allemand (DE) - Terminé
- [x] Créer fichier de traduction locales/de.json
- [x] Ajouter l'Allemand dans i18n.ts
- [x] Ajouter l'option Deutsch dans SettingsScreen
- [x] Changement de langue vers l'Allemand fonctionnel


## Implémentation Calendrier (terminé ✅)
- [x] Analyser le code du Calendrier web
- [x] Créer CalendarScreen avec vue mois
- [x] Implémenter ajout d'événement (modal complet)
- [x] Implémenter modification d'événement (modal complet)
- [x] Implémenter suppression d'événement
- [x] Intégrer requêtes tRPC (events.list, events.create, events.update, events.delete)
- [x] Ajouter catégories avec icônes et couleurs (6 catégories)
- [x] Highlight du jour actuel (bordure violette)
- [x] Affichage heures précises (HH:mm)
- [x] Système de rappels (5min, 15min défaut, 30min, 1h, 2h, 1 jour)
- [x] Option privé (🔒)
- [x] Support multilingue (FR/EN/DE)
- [ ] Tester toutes les fonctionnalités


## Bug swipe navigation - Worklet error
- [x] Corriger l'erreur "Tried to synchronously call a non-worklet function getNextScreen"
- [x] Marquer getNextScreen et getPreviousScreen comme 'worklet' pour React Native Reanimated
- [ ] Tester le swipe gauche/droite après correction


## Problèmes UI/UX à corriger
- [x] LoginScreen : Carte commence trop haut, doit commencer après la safe zone (ajout padding-top: 60)
- [x] Swipe navigation saccadé et lent (amélioration avec withSpring)
- [x] Scroll vertical bloqué par le SwipeNavigator (détection horizontal vs vertical)
- [x] Différencier swipe horizontal (navigation) vs vertical (scroll) (activeOffsetX + failOffsetY)
- [ ] Tester les corrections


## Amélioration swipe navigation (version optimisée)
- [x] Augmenter seuil à 50% pour éviter navigations accidentelles
- [x] Augmenter vélocité threshold à 1200 pour swipes intentionnels
- [x] Ajouter rubber band effect (limite à 70% de l'écran)
- [x] Améliorer animation withSpring (damping: 25, stiffness: 120)
- [x] Ratio plus strict pour détection horizontale (2x au lieu de 1.5x)
- [x] Augmenter activeOffsetX à 15px et failOffsetY à 25px
- [ ] Tester la nouvelle version


## Refonte architecture : Header fixe + Swipe fluide (comme WebView)
- [x] Analyser structure actuelle AppNavigator
- [x] Créer composant FixedHeaderLayout avec header en haut
- [x] Extraire le header du Drawer Navigator (headerShown: false)
- [x] Créer zone de contenu swipable en dessous du header
- [x] Adapter SwipeNavigator pour fonctionner avec le nouveau layout
- [x] Garder le Drawer (menu hamburger) fonctionnel
- [ ] Tester navigation swipe avec header fixe
- [ ] Tester que tous les écrans fonctionnent correctement


## Header fixe complet comme WebView
- [x] Créer composant RichHeader avec layout complet
- [x] Ajouter avatar + nom utilisateur (récupéré via tRPC)
- [x] Intégrer menu hamburger dans le header
- [x] Déplacer Actions Rapides depuis Dashboard vers header (modal)
- [x] Implémenter onglet Notifications avec badge (nombre non lues)
- [x] Ajouter toggle mode sombre (clair/sombre)
- [x] Ajouter bouton déconnexion avec icône
- [x] Supprimer titre du header (garder uniquement dans contenu pages)
- [ ] Tester que le header reste fixe pendant swipe
- [ ] Vérifier responsive et safe area


## Corrections design header (urgent)
- [x] Mettre tout le header sur 1 seule ligne (pas 2)
- [x] Remplacer texte "dashboard.quickActions" par juste icône flash
- [x] Réduire taille avatar (32px au lieu de 40px)
- [x] Optimiser espacements et padding
- [x] Corriger chargement du nom utilisateur (placeholder "Utilisateur")
- [x] Rendre le header plus compact et élégant


## Corrections safe zone et duplication (urgent)
- [x] Vérifier SafeAreaView dans FixedHeaderLayout
- [x] Header doit commencer sous la barre de statut (fond violet sur SafeAreaView)
- [x] Supprimer header utilisateur de DashboardScreen (avatar + nom + famille)
- [x] Garder uniquement titre "Accueil" et widgets dans Dashboard
- [x] Vérifier que le nom n'apparaît qu'une fois (dans header fixe)


## Correction header safe zone (urgent)
- [x] Utiliser SafeAreaView uniquement pour la zone de statut (fond violet)
- [x] Header commence APRÈS la safe zone (pas dedans)
- [x] Safe zone vide avec fond violet
- [x] Header fixe en dessous de la safe zone


## Optimisation swipe fluide (pre-loading + lazy loading)
- [x] Désactiver lazy loading dans Drawer Navigator (lazy={false})
- [x] Optimiser animation swipe avec withTiming au lieu de withSpring
- [x] Réduire seuil de swipe (30% au lieu de 50%)
- [x] Réduire velocity threshold (800 au lieu de 1200)
- [x] Animation plus rapide (250ms au lieu de spring)
- [x] Garder les pages en cache (pas de unmount)
- [ ] Tester fluidité du swipe horizontal


## Transition fondu entre pages (cross-fade)
- [x] Implémenter fade out de la page actuelle pendant swipe
- [x] Implémenter fade in de la page suivante pendant swipe
- [x] Ajouter opacity animée basée sur translateX (interpolate)
- [x] Transition douce comme WebView (pas de changement brusque)
- [x] Duration 300ms (0.3s) comme préférence utilisateur
- [ ] Tester que le texte ne "saute" plus


## Correction transition après fade out
- [x] Éliminer réapparition brève de la page après fade out
- [x] Ajouter délai avant reset translateX (50ms pour montage nouvelle page)
- [x] Corriger sursaut au premier swipe (isTransitioning state)
- [x] Garder opacity à 0 pendant changement de page (>90% translateX)
- [x] Bloquer swipe pendant transition
- [ ] Transition fluide sans artefacts visuels


## Séparation header et correction swipe bloqué (CRITIQUE)
- [x] Déplacer RichHeader EN DEHORS de SwipeNavigator (dans FixedHeaderLayout)
- [x] Header doit être TOUJOURS fixe (ne jamais bouger pendant swipe)
- [x] Seul le contenu doit swiper (pas le header)
- [x] Corriger bug swipe bloqué après un tour complet
- [x] Corriger logique isTransitioning (reset via useEffect)
- [x] Bloquer swipe pendant transition (onStart + onUpdate)
- [ ] Tester que header ne bouge plus pendant swipe


## Migration vers PagerView (swipe natif fluide)
- [x] Installer react-native-pager-view
- [x] Créer PagerNavigator avec toutes les 13 pages
- [x] Remplacer SwipeNavigator par PagerView
- [x] Synchroniser PagerView avec Drawer Navigator (useNavigationState)
- [x] Header reste fixe (en dehors de PagerView)
- [x] Toutes les pages restent montées (offscreenPageLimit=1)
- [ ] Tester swipe fluide sans sursaut
- [ ] Tester swipe infini (pas de blocage)


## Refonte architecture drawer + PagerView (STABLE)
- [x] Créer CustomDrawerContent avec liste des 13 pages
- [x] 1 seul écran Drawer "Home" (pas 13)
- [x] PagerView à l'intérieur du Drawer avec ref
- [x] Clic drawer → setPage() instantané (pas d'animation)
- [x] Swipe → Animation fluide PagerView
- [x] Synchronisation drawer/PagerView stable (ref partagée)
- [x] Header fixe (ne bouge jamais)
- [ ] Tester navigation drawer + swipe


## Corrections finales swipe + menu
- [x] Corriger synchronisation pagerRef dans CustomDrawerContent (handlePageSelect)
- [x] Activer liens menu hamburger (tous les onglets cliquables)
- [x] Nettoyer code AppNavigator (PAGES array)
- [x] Ajouter console.log pour debug menu
- [ ] Tester navigation menu hamburger
- [ ] Note: Swipe circulaire pas supporté nativement par PagerView (limitation)


## Refonte complète navigation + Dashboard

### Navigation (Swipe circulaire + Menu)
- [x] Installer react-native-reanimated-carousel
- [x] Remplacer PagerView par Carousel avec loop infini
- [x] Configurer carousel pour 13 pages circulaires
- [x] Carousel avec loop=true (swipe circulaire natif)
- [x] Améliorer sensibilité menu hamburger (activeOpacity=0.7 + hitSlop 10px)
- [ ] Tester swipe circulaire (page 13 → page 1)

### Dashboard - Page d'accueil
- [x] Récupérer nom utilisateur via tRPC (afficher dans header - Déjà fait dans RichHeader)
- [ ] Actions rapides → Fonctionnement identique bouton + WebView (TODO)
- [x] Enlever barre raccourcis (favorites bar supprimée)
- [x] Résumé du jour : Ajouter liens cliquables (TouchableOpacity)
  - [x] Événements → Onglet Calendrier
  - [x] Tâches → Onglet Tâches
  - [x] Messages → Onglet Messages
- [x] Enlever section "Tâches récentes" (supprimée)
- [x] Garder aperçu événements du jour (todayEventsList)
- [x] Ajouter aperçu 3 prochains anniversaires à venir (slice(0, 3))


## Amélioration transition swipe (Option 4)
- [x] Ajouter effet de fondu (opacity) pendant le swipe (customAnimation)
- [x] ~~Ajouter mode parallax pour effet de profondeur~~ (retiré car chevauchement)
- [x] ~~Ajouter léger zoom (scale 0.95) pendant transition~~ (retiré car chevauchement)
- [x] Retour au swipe horizontal classique avec fade léger (opacity 0.3)
- [x] Optimiser animation pour masquer freinage à 75%
- [ ] Tester transition ultra-douce comme WebView

## Amélioration transition swipe - Slide vertical avec fondu (comme WebView)
- [x] Remplacer translateX par translateY (slide de bas en haut)
- [x] Page actuelle : fade out pendant swipe (opacity 0.6)
- [x] Nouvelle page : entre par le bas avec fade in (translateY 30%)
- [x] Ajouter léger zoom (scale 0.1) pour effet de profondeur
- [x] Éliminer complètement le freinage/accroc en fin de transition
- [ ] Tester transition ultra-douce comme WebView

## Bug chevauchement pages + freinage persistant
- [x] Transition verticale cause chevauchement des pages (identifié)
- [x] Freinage en fin de transition toujours présent (75-100%)
- [x] Retirer customAnimation (cause chevauchement)
- [x] Utiliser animation native spring avec config optimisée
- [x] Config: damping=20, stiffness=90, mass=0.8 (ultra-fluide)
- [ ] Tester transition ultra-fluide comme WebView sans freinage

## Migration vers InfiniteSwiper personnalisé - Solution finale
- [x] Créer composant InfiniteSwiper personnalisé
- [x] Utiliser react-native-gesture-handler + reanimated (natif 60fps)
- [x] Remplacer react-native-reanimated-carousel par InfiniteSwiper
- [x] Implémenter navigation avec 3 pages en mémoire (préc, actuelle, suiv)
- [x] Swipe gauche/droite pour changer de page
- [x] Animation withTiming 250ms (ultra-fluide, pas d'accroc)
- [x] Swipe circulaire infini (page 13 → page 1, calcul modulo)
- [x] Seuil 30% ou vélocité > 500 pour déclencher swipe
- [x] activeOffsetX=20 + failOffsetY=10 (pas d'interférence drawer)
- [x] Effet fade léger pendant transition (opacity)
- [ ] Tester fluidité ultra-douce comme WebView

## Migration vers react-native-deck-swiper (bibliothèque mature)
- [x] Installer react-native-deck-swiper
- [x] Créer PageDeckSwiper wrapper pour navigation
- [x] Adapter pour navigation entre pages (pas juste cartes Tinder)
- [x] Implémenter swipe circulaire infini (3 copies des 13 pages)
- [x] Désactiver swipe vertical (horizontalSwipe only)
- [x] Configurer animation fluide (animateCardOpacity)
- [x] stackSize=3, stackSeparation=0, stackScale=0 (pas d'effet pile)
- [ ] Tester fluidité ultra-douce comme WebView

## Bug flash rapide entre pages (deck-swiper)
- [x] Flash/aperçu très rapide de la page précédente avant affichage nouvelle page
- [x] Augmenter stackSize de 3 à 5 (plus de pages en mémoire)
- [x] Désactiver animateCardOpacity (cause du flash)
- [x] stackScale=1 au lieu de 0 (meilleur rendu)
- [x] backgroundColor="#ffffff" au lieu de transparent
- [x] swipeAnimationDuration=200ms (transition rapide)
- [x] outputRotationRange pour rotation légère pendant swipe
- [ ] Tester si le flash a disparu

## SimpleSwipeNavigator - Reproduction exacte WebView
- [x] Analyser code WebView (useSwipeNavigation + PageTransition)
- [x] Identifier animations: withTiming 200ms + easeInOut
- [x] Créer SimpleSwipeNavigator avec PanGestureHandler
- [x] Seuil 80px minimum (comme WebView)
- [x] Animation slide + fade (comme framer-motion)
- [x] 3 pages en mémoire (préc, actuelle, suiv)
- [x] Navigation circulaire (modulo)
- [x] Bloquer pendant transition (isTransitioning)
- [x] withTiming 200ms + Easing.inOut (pas spring!)
- [ ] Tester fluidité identique WebView

## Bug flash page précédente (SimpleSwipeNavigator)
- [x] Séquence bugguée: Accueil → swipe → Calendrier entre → Flash Accueil → Calendrier
- [x] Problème de timing dans onPageChange (appelé trop tard)
- [x] Nettoyer modules inutilisés (carousel, deck-swiper) pour éviter interférences
- [x] Supprimer fichiers obsolètes (InfiniteSwiper.tsx, PageDeckSwiper.tsx)
- [x] Corriger timing: onPageChange appelé AVANT animation (pas après)
- [x] Reset translateX APRÈS animation (dans callback)
- [ ] Tester transition fluide sans flash

## Amélioration fade out pour masquer flash (2 variantes)
- [x] Observation: Flash plus marqué au début (Accueil, Calendrier) qu'à la fin (Demandes, Notes)
- [x] Cause: Problème rendu/chargement premières pages
- [x] Variante 1: Fade out horizontal prononcé (coefficient 1.5 au lieu de 1)
- [x] Variante 1 insuffisante: accroc toujours présent en fin de chargement
- [x] Variante 2: Fade out vertical (translateY + opacity) comme WebView
- [x] Page sortante: translateY -50px + fade out (monte et disparait)
- [x] Page entrante: translateY 50px → 0 + fade in (descend et apparait)
- [x] Exactement comme framer-motion WebView
- [ ] Tester variante 2 (devrait masquer complètement l'accroc)

## Augmentation durée animation pour temps de chargement
- [x] Observation: 200ms trop rapide, pages n'ont pas temps de charger complètement
- [x] Accroc en fin de transition = problème de chargement
- [x] Augmenter durée: 200ms → 300ms (cohérent avec préférence UI universelle)
- [x] Appliqué à toutes les animations withTiming (3 occurrences)
- [x] Laisser plus de temps aux pages pour se charger
- [ ] Tester si accroc disparaît avec 300ms

## Bug aperçu page d'après pendant chargement
- [x] Séquence: Accueil → Calendrier → Flash Tâches (page d'après!) → Calendrier
- [x] Cause: Pendant chargement, nextIndex s'affiche brièvement au lieu de currentIndex
- [x] React Native pré-charge 3 pages (prev, current, next)
- [x] Pendant transition, nextIndex "fuite" et s'affiche
- [x] Solution: Masquer prev/next pages pendant isTransitioning
- [x] Rendu conditionnel: {!isTransitioning && <PrevPage />}
- [x] Ne montrer QUE currentPage pendant chargement
- [ ] Tester si flash page d'après a disparu

## Bug double chargement page (accroc pendant fade in)
- [x] Séquence: Fade out ✅ → Fade in commence ✅ → Fade in ne finit pas ❌ → Page recharge → ACCROC
- [x] Cause: onPageChange appelé AVANT animation → React re-render pendant fade in
- [x] Double chargement: page charge pendant fade in, puis recharge après
- [x] Solution: Appeler onPageChange APRÈS animation (dans callback)
- [x] Déplacé onPageChange dans withTiming callback (2 occurrences)
- [x] Ordre correct: Fade out → Fade in → onPageChange → Pas de double chargement
- [ ] Tester si accroc a disparu

## Abandon swipe + Nouvelle navigation avec flèches
- [x] Enlever SimpleSwipeNavigator (swipe ne fonctionne pas correctement)
- [x] Créer ArrowNavigator component
- [x] Ajouter flèches gauche/droite pour navigation entre pages
- [x] Flèches positionnées aux bords (gauche: 16px, droite: 16px)
- [x] Flèches au milieu vertical (50%)
- [x] Navigation circulaire (page 13 → page 1)
- [x] Remplacer dans AppNavigator.tsx
- [x] Tester navigation avec flèches (commité)

## Centrage titres et boutons
- [x] Créer composant PageHeader réutilisable
- [x] Centrer les titres de pages
- [x] Mettre boutons "Nouveau" en dessous, centrés
- [x] Appliquer à CalendarScreen
- [x] Appliquer à TasksScreen
- [x] Appliquer à ShoppingScreen
- [x] Appliquer à MessagesScreen
- [x] Appliquer à RequestsScreen
- [x] Appliquer à NotesScreen
- [x] Appliquer à BudgetScreen
- [x] Appliquer à RewardsScreen
- [x] Tester affichage centré (commité)

## Barre de favoris page d'accueil
- [x] Ajouter barre de favoris sur page d'accueil
- [x] Favoris par défaut (Calendrier, Tâches, Courses, Messages)
- [x] FavoritesBar component créé
- [ ] User peut définir ses favoris pour navigation rapide (TODO: customization)
- [x] Comme dans WebView

## Correction nom utilisateur
- [ ] Actuellement affiche "Utilisateur" au lieu du vrai nom
- [ ] Doit afficher "Ixari Alexandre" (nom de l'utilisateur)
- [x] Ajouter logs de débogage dans AuthContext
- [ ] Vérifier ce que l'API renvoie lors du login
- [ ] Vérifier si user.name est bien stocké dans AsyncStorage
- [ ] Corriger selon le problème identifié

## Actions rapides (remplacer éclair par +)
- [x] Remplacer icône éclair par icône + (add)
- [x] Garder seulement 5 options (comme WebView):
  - [x] Nouvel événement
  - [x] Nouvelle tâche
  - [x] Nouvelle note
  - [x] Nouvelle dépense
  - [x] Nouvelle requête
- [x] Retirer les autres options (Messages, Courses, Récompenses)
- [x] Tester modal actions rapides (commité)
- [ ] Supprimer les autres options


## Réorganisation layout + Favoris colorés
- [x] Créer PageHeaderWithArrows component
- [x] Flèches gauche/droite sur la même ligne que le titre
- [x] Appliquer à tous les écrans (Calendar, Tasks, Shopping, Messages, Requests, Notes, Budget, Rewards)
- [x] Titre toujours juste sous header (comme "Calendrier")
- [x] Page d'accueil: Titre "Accueil" en haut avec flèches
- [x] Page d'accueil: Favoris en dessous du titre "Accueil"
- [x] Utiliser mêmes icônes que menu hamburger dans favoris (emojis)
- [x] Ajouter couleurs aux icônes favoris (backgrounds colorés)
- [x] Tester affichage réorganisé (commité)

## Personnalisation favoris (appui long)
- [ ] Appui long sur favori pour modifier/retirer
- [ ] Appui long sur page (menu) pour ajouter aux favoris
- [ ] Modal de gestion des favoris
- [ ] Sauvegarder favoris dans AsyncStorage
- [ ] Tester personnalisation


## Bugs layout après réorganisation
- [x] Flèches gauche/droite ne s'affichent pas (ArrowNavigator passe bien les props)
- [x] Page Paramètres : pas de titre "Paramètres" (ajouté PageHeaderWithArrows)
- [x] Ajouter PageHeaderWithArrows à SettingsScreen
- [x] Ajouter PageHeaderWithArrows à HelpScreen
- [x] Ajouter PageHeaderWithArrows à MembersScreen
- [x] Ajouter PageHeaderWithArrows à ReferralScreen
- [x] Tester affichage des flèches (commité)


## Corrections 10 février 2026 - Flèches + Espacement
- [x] Flèches de navigation non visibles sur les pages (corrigé - onPrevious/onNext ajoutés à toutes les pages)
- [x] Espacement insuffisant entre barre de recherche et titre sur page Courses (corrigé - paddingTop: 24)
- [x] Pages corrigées: Budget, Messages, Notes, Requests, Rewards, Shopping, Tasks
- [x] Commit et push sur GitHub (commit e081662)


## Nouvelle approche navigation - Flèches flottantes (10 février 2026)
- [x] Créer composant FloatingNavigationArrows (flèches en bas de l'écran)
- [x] Intégrer dans ArrowNavigator
- [ ] Tester et valider visuellement

## Amélioration flèches navigation (10 février 2026)
- [x] Modifier PageHeaderWithArrows : flèches sur même ligne que titre (petites, violet)
- [x] Réduire espacement page Courses (comme Tâches/Demandes)
- [x] Supprimer FloatingNavigationArrows (obsolète)
- [x] Nettoyer ArrowNavigator


## Débogage flèches navigation (10 février 2026)
- [ ] Ajouter fond rouge temporaire aux flèches pour débogage
- [ ] Identifier pourquoi les flèches ne s'affichent pas


## Finalisation flèches navigation (10 février 2026)
- [ ] Changer couleur flèches : rouge → violet (#7c3aed)
- [ ] Réduire espacement Lists Tabs et Progress Bar sur ShoppingScreen
- [ ] Vérifier que DashboardScreen n'affiche PAS de flèches


## REFONTE COMPLÈTE - Page par page (Nouvelle demande utilisateur)

### Boutons de navigation (TOUTES les pages)
- [x] Changer fond violet → blanc
- [x] Changer flèches blanches → violettes
- [x] Ajouter ombre pour relief

### Page Accueil - Header et navigation
- [x] Afficher le nom de l'utilisateur dans le header (déjà dans RichHeader)
- [x] Remplacer "Actions rapides" par icône "+" (déjà dans RichHeader)
- [x] Ajouter les flèches de navigation sur la page Accueil (actuellement absentes)
- [x] Réduire l'espace entre "Accueil" et "Favoris" (similaire à l'espace safe zone → titre)

### Page Accueil - Icônes raccourcis/Favoris
- [x] Enlever les textes sous les icônes (Calendrier, Tâches, Courses, Messages)
- [x] Augmenter à 5 raccourcis (au lieu de 4)
- [x] Corriger les liens de navigation (actuellement ne fonctionnent pas)
- [x] Implémenter appui long pour choisir/enlever des favoris (console.log pour l'instant)

### Page Accueil - Carte Résumé du jour
- [x] Ajouter padding de 8 pour aérer
- [x] Rendre les compteurs cliquables avec redirection
  - [x] Compteur événements → page Calendrier
  - [x] Compteur tâches en cours → page Tâches
  - [x] Compteur messages non lus → page Messages

### Page Accueil - Nouvelles cartes
- [x] Créer carte "Événements du jour" (scrollable, max 3)
- [x] Placeholder si pas d'événements : "Profitez d'un jour de repos..." ou message drôle
- [x] Créer carte "Prochains anniversaires" (3 prochains)


## REFONTE Dashboard - Reproduction exacte WebView

### Favoris
- [x] Remplacer cercles par boutons rectangulaires avec icône + texte
- [x] Garder max 5 favoris
- [x] Ajouter icône étoile ⭐ à gauche
- [x] Bouton "+" pour ajouter
- [ ] Suppression avec X au survol (ou appui long sur mobile) - TODO: implémenter modal

### Résumé du jour
- [x] Ajouter onglets Jour/Semaine
- [x] Ajouter bouton Filtres (dropdown) - UI prête, fonctionnalité à implémenter
- [x] Ajouter graphique de tendance (7 derniers jours)
- [x] Créer carte verte "Tâches à faire aujourd'hui" (compteur + flèche)
- [x] Créer section "Événements à venir" (liste max 5)
- [x] Créer carte bleue "Messages non lus" (compteur + flèche)
- [x] Rendre les cartes cliquables avec navigation

### Anniversaires
- [x] Ajouter flèches → à droite de chaque personne


## CORRECTIONS URGENTES - Page Accueil

### Bugs de navigation et raccourcis
- [x] Favoris : Les raccourcis ne fonctionnent pas → corriger la navigation
- [ ] Flèches navigation droite/gauche dans PageHeader → ne fonctionnent pas (dépend de ArrowNavigator)
- [x] Carte "Tâches à faire" : Raccourci/renvoi ne fonctionne pas
- [x] Événements à venir : Rendre cliquables → navigation vers Calendrier + jour respectif
- [x] Messages : Raccourci/renvoi ne fonctionne pas
- [x] Anniversaires : Chaque ligne cliquable → navigation vers Calendrier + jour respectif

### Modifications design
- [x] Enlever le graphique de tendance de la page Accueil (le mettre dans Tâches plus tard)
- [x] Créer une carte séparée pour "Prochains anniversaires" (actuellement dans le widget)
- [x] Diminuer l'espace entre titre "Accueil" et étoile favoris de moitié (8px au lieu de 12px)

### RichHeader (App Header)
- [x] Icône Actions rapides : Doit être un "+" (15ème fois demandé !)
- [x] Dropdown Actions rapides : Tout doit être l'un sous l'autre (logo + titre "Nouveau")

### Vérifications
- [x] Compteur messages : Vérifier qu'il affiche le bon nombre (filtre isRead === 0)


## BUGS RESTANTS - Page Accueil (d'après captures d'écran)

- [ ] Flèches navigation : Icônes Ionicons ne s'affichent pas (problème de build)
- [x] Dropdown titre : "dashboard.quickActions" au lieu de "Actions rapides"
- [x] Carte Anniversaires : Présente dans le code (s'affiche si anniversaires < 30 jours)
- [x] Navigation Favoris : Code correct (onNavigate passé)
- [x] Navigation Tâches : Code correct (onNavigate passé)
- [x] Navigation Messages : Code correct (onNavigate passé)
- [ ] REBUILD APK nécessaire pour voir les icônes et tester la navigation


## ONBOARDING - Reproduction WebView

### Phase 1 : Composants de base
- [x] Créer OnboardingScreen.tsx (Modal fullscreen)
- [x] Définir ONBOARDING_STEPS (9 étapes)

### Phase 2 : UI et animations
- [x] Layout Modal avec fond semi-transparent
- [x] Barre de progression en haut
- [x] Boutons Précédent/Suivant
- [x] Indicateurs de progression (dots)
- [ ] Animations de transition entre étapes (optionnel)

### Phase 3 : Logique
- [x] Navigation entre étapes (currentStep state)
- [x] Sauvegarde AsyncStorage (hasSeenOnboarding)
- [x] Intégration dans AuthContext
- [x] Affichage automatique à la première connexion

### Phase 4 : Actions
- [x] Boutons d'action pour chaque étape
- [ ] Navigation vers pages correspondantes (TODO: implémenter)
- [x] Bouton "Terminer" sur dernière étape


## BUG URGENT - CalendarScreen

- [x] Les événements ne s'affichent pas dans le calendrier
- [x] Vérifier la requête tRPC events.list (OK)
- [x] Vérifier le filtrage par date (OK)
- [x] Vérifier l'affichage sur le calendrier (marqueurs) (OK)
- [x] Corriger handleCreateEvent : startDate + durationMinutes + isPrivate (0/1)
- [x] Corriger handleUpdateEvent : startDate + durationMinutes + isPrivate (0/1)


## AMÉLIORATION Formulaire Création Événements

### Champs manquants par rapport à WebView
- [ ] Sélecteur de date (DatePicker) au lieu de date fixe
- [ ] Attribution : Sélection des participants (membres de la famille)
- [ ] Dropdown pour le type d'événement (au lieu de boutons)
- [ ] Récurrence (quotidien, hebdomadaire, mensuel, annuel)
- [ ] Date de fin de récurrence
- [ ] Approbation requise (oui/non)

### Améliorations UI
- [ ] Utiliser des Pickers natifs React Native
- [ ] Améliorer le layout du formulaire
- [ ] Ajouter validation des champs


## BUG URGENT - Navigation

### Erreurs de navigation
- [x] Actions rapides : "Notes" n'existe pas → utiliser pageIndex au lieu de nom
- [x] Actions rapides : "Calendar" n'existe pas → utiliser pageIndex au lieu de nom
- [x] Favoris Dashboard : Navigation fonctionne (utilise déjà pageIndex)
- [x] Confusion anglais/français dans les noms de pages → résolu

### Diagnostic nécessaire
- [x] Vérifier AppNavigator : système de carousel avec index 0-12
- [x] Vérifier si navigation par nom ou par index : INDEX
- [x] Harmoniser tous les appels de navigation : QuickActionsModal corrigé
- [x] Passer onNavigate : AppNavigator → FixedHeaderLayout → QuickActionsModal


## REFONTE NAVIGATION - Swipe Circulaire avec react-native-reanimated-carousel

### Phase 1 : Nettoyage
- [x] Supprimer ArrowNavigator.tsx
- [x] Supprimer PageHeaderWithArrows.tsx  
- [x] Nettoyer les imports dans AppNavigator
- [ ] Supprimer props onPrevious/onNext des pages (si nécessaire)

### Phase 2 : Installation
- [x] Installer react-native-reanimated-carousel
- [x] Vérifier react-native-reanimated (déjà installé)
- [x] Vérifier react-native-gesture-handler (déjà installé)

### Phase 3 : Implémentation
- [x] Créer nouveau AppNavigator avec Carousel
- [x] Configuration loop=true (swipe circulaire infini)
- [x] Configuration avec bonnes pratiques :
  - [x] useRef pour carouselRef
  - [x] windowSize=3 (optimisation mémoire)
  - [x] activeOffsetX=20 (pas d'interférence drawer)
  - [x] mode="parallax" (transition fluide)
  - [x] Animations fluides avec react-native-reanimated
- [x] Intégrer FixedHeaderLayout (header fixe)
- [x] Synchroniser avec CustomDrawerContent (carouselRef.scrollTo)

### Phase 4 : Tests
- [x] Code pushé sur GitHub (commit 95b6e99)
- [ ] Tester swipe gauche/droite (nécessite rebuild APK)
- [ ] Tester swipe circulaire (page 13 → page 1)
- [ ] Tester menu hamburger
- [ ] Vérifier header fixe
- [ ] Vérifier performance (60fps)

### Bonnes pratiques appliquées
- ✅ useRef pour éviter re-renders
- ✅ FlatList au lieu de ScrollView
- ✅ react-native-reanimated pour animations
- ✅ memo pour mémoriser composants
- ✅ Math.max/Math.min pour limites
- ✅ Bibliothèque mature et testée


---

## 🚨 BUGS CRITIQUES - 11 FÉVRIER 2026 (APK commit af9511a)

### Bug 1: Titres de pages manquants ✅ CORRIGÉ
- [x] Les titres de toutes les pages ont disparu (cachés ou supprimés)
- [x] Cause: Suppression de PageHeaderWithArrows sans remplacement
- [x] Solution: Ajouter un titre Text simple dans chaque page (sous RichHeader)
- [x] Affecter: Toutes les pages sauf Dashboard
- [x] Commit: 485f3a7 - Titres ajoutés dans 11 pages

### Bug 2: Conflit de gestes Scroll vs Swipe Navigation ✅ CORRIGÉ
- [x] Quand on swipe vers le bas (scroll vertical), la page swipe horizontalement (navigation)
- [x] Le ScrollView interfère avec le Carousel (react-native-reanimated-carousel)
- [x] La page affiche "recharger" au lieu de scroller normalement
- [x] Solution: Augmenter activeOffsetX à 50px (au lieu de 20px)
- [x] Solution: Ajouter failOffsetY à 30px pour donner priorité au scroll vertical
- [x] Affecter: Toutes les pages avec ScrollView (Tâches, Messages, Calendrier, etc.)
- [x] Commit: 485f3a7 - Gestes corrigés dans AppNavigator.tsx

### Bug 3: Layout et SafeArea ⚠️ À TESTER
- [ ] Les contenus commencent trop haut (cachés derrière le RichHeader)
- [ ] Revoir la structure SafeAreaView dans chaque page
- [ ] S'assurer que le contenu commence APRÈS le RichHeader (padding-top ou margin-top)
- [ ] Note: Les titres ajoutés devraient résoudre partiellement ce problème


## 🚨 NOUVEAUX BUGS - 11 FÉVRIER 2026 (APK commit 485f3a7)

### Bug 4: Page d'accueil sans titre ✅ CORRIGÉ
- [x] DashboardScreen n'a pas de titre "Accueil" comme les autres pages
- [x] Solution: Ajouter le titre "Accueil" en haut de DashboardScreen
- [x] Commit: 4a8bfa1 - Titre "Accueil" ajouté

### Bug 5: Barre de favoris supprimée ✅ PAS UN BUG
- [x] La barre de favoris (FavoritesBar) est présente dans DashboardScreen
- [x] Fausse alerte - la barre de favoris n'a jamais été supprimée

### Bug 6: Scroll vertical ne fonctionne toujours pas ⚠️ TENTATIVE 2
- [x] Malgré activeOffsetX=50 et failOffsetY=30, le scroll reste bloqué
- [x] Le refresh ne fonctionne pas non plus
- [x] Cause identifiée: failOffsetY BLOQUE le scroll vertical au lieu de le permettre!
- [x] Tentative 1: activeOffsetX=100 + failOffsetY=10 → Échec
- [x] Tentative 2: Supprimer failOffsetY complètement + activeOffsetX=80
- [x] Commit: ac449f7 - failOffsetY supprimé
- [ ] À TESTER: Vérifier si le scroll fonctionne maintenant
- [ ] Explication: failOffsetY désactive le geste si mouvement vertical détecté (inverse de ce qu'on veut)
- [ ] Si ça ne marche toujours pas: Désactiver complètement le swipe et garder uniquement le menu


---

## 🆘 SOLUTION DE SECOURS - FlatList Circular Pager

### Contexte
Si le scroll vertical ne fonctionne toujours pas après le commit `ac449f7` (suppression de failOffsetY), une solution de secours est prête.

### Fichiers créés
- ✅ `components/CircularPager.tsx` : Composant FlatList horizontal circulaire
- ✅ `navigation/AppNavigator.flatlist.tsx` : AppNavigator avec FlatList au lieu de Carousel
- ✅ `NAVIGATION_SWITCH.md` : Documentation pour basculer entre les deux solutions

### Comment activer la solution de secours

```bash
cd /home/ubuntu/fri2plan-native-work/navigation
mv AppNavigator.tsx AppNavigator.carousel.tsx
mv AppNavigator.flatlist.tsx AppNavigator.tsx
```

Puis rebuild :
```bash
npm install
eas build --profile development --platform android
```

### Avantages de la solution FlatList
- ✅ Composant natif React Native (pas de conflit de gestes)
- ✅ Scroll vertical fonctionne sans problème
- ✅ Plus simple et plus performant
- ✅ Swipe circulaire infini avec duplication des données

### Inconvénients
- ❌ Animations moins sophistiquées que Carousel
- ❌ Pas d'effets parallax
- ❌ Transitions plus basiques

### Décision
- [ ] Tester d'abord le build actuel (ac449f7)
- [ ] Si le scroll ne fonctionne toujours pas → Activer la solution FlatList
- [ ] Si le scroll fonctionne → Garder la solution Carousel


---

## ✅ SOLUTION FLATLIST ACTIVÉE - 11 FÉVRIER 2026

### Décision
La solution de secours FlatList a été activée (Commit `2cfa230`) car le scroll vertical ne fonctionnait toujours pas avec react-native-reanimated-carousel.

### Changements effectués
- ✅ `AppNavigator.tsx` utilise maintenant `CircularPager` (FlatList)
- ✅ Ancienne version Carousel sauvegardée dans `AppNavigator.carousel.tsx`
- ✅ Swipe horizontal circulaire infini avec duplication des données
- ✅ Composant natif React Native (pas de conflit de gestes)

### Avantages
- ✅ Scroll vertical devrait fonctionner sans problème
- ✅ Swipe horizontal fonctionne avec `pagingEnabled={true}`
- ✅ Plus simple et plus performant
- ✅ Pas de dépendance externe complexe

### À tester après rebuild
- [ ] Le scroll vertical fonctionne correctement
- [ ] Le swipe horizontal fonctionne (navigation entre pages)
- [ ] Le swipe circulaire infini fonctionne (dernière page → première page)
- [ ] Le menu hamburger fonctionne toujours
- [ ] Les transitions sont fluides

### Prochaines étapes
1. Rebuild l'APK : `eas build --profile development --platform android`
2. Tester le scroll et le swipe
3. Si ça fonctionne → Garder la solution FlatList
4. Si ça ne fonctionne pas → Investiguer plus en profondeur


---

## 🎨 REFONTE COMPLÈTE PAGE ACCUEIL - 11 FÉVRIER 2026

### 1. Titres de pages ✅
- [x] Centrer les titres de toutes les pages (actuellement alignés à gauche)
- [x] Appliquer le style cohérent : `textAlign: 'center'`
- [x] 6 fichiers modifiés automatiquement

### 2. Barre de favoris ⭐ ✅
- [x] Créer nouveau composant FavoritesBar.tsx
- [x] Enlever le texte sous les icônes (garder uniquement les icônes)
- [x] Passer de 3 à 5 favoris affichés
- [x] Implémenter appui long → Ouvrir modal pour sélectionner/désélectionner un favori
- [x] Implémenter appui bref → Redirection vers la page concernée
- [x] Intégrer dans DashboardScreen
- [ ] Stocker les favoris sélectionnés (AsyncStorage pour persistance - optionnel)

### 3. Widgets Tâches et Messages côte à côte 📊
- [ ] Réorganiser en layout horizontal (50% / 50%)
- [ ] Enlever le texte superflu ("à faire aujourd'hui", etc.)
- [ ] Garder uniquement : Titre ("Tâches" ou "Messages") + Compteur
- [ ] Centrer et justifier le contenu
- [ ] Implémenter navigation au clic → Redirection vers page Tâches/Messages

### 4. Widget Événements amélioré 📅
- [ ] Ajouter toggle Jour/Semaine
- [ ] Mode Jour : Afficher événements du jour uniquement
- [ ] Mode Semaine : Afficher événements de la semaine (lundi-dimanche)
- [ ] Limiter à 3 événements visibles
- [ ] Si plus de 3 → Ajouter scroll dans le widget
- [ ] Implémenter navigation au clic → Redirection vers Calendrier sur le jour de l'événement

### 5. Nouveau widget Anniversaires 🎂
- [ ] Créer composant BirthdaysWidget
- [ ] Afficher les 3 prochains anniversaires
- [ ] Design cohérent avec les autres widgets
- [ ] Implémenter navigation au clic → Redirection vers Calendrier sur le jour de l'anniversaire
- [ ] Gérer le cas où il n'y a pas d'anniversaires à venir

### Notes techniques
- Utiliser react-native-gesture-handler pour appui long
- Navigation : Utiliser le système de navigation existant (setCurrentPage)
- Widgets : Garder le design cohérent (couleurs, bordures, padding)
- Performance : Optimiser le rendu des listes (FlatList si nécessaire)


---

## 🐛 BUGS ET AMÉLIORATIONS - 11 FÉV 2026 (RETOUR UTILISATEUR)

### A. Titre "Accueil" pas centré ✅
- [x] Le titre "Accueil" est aligné à gauche au lieu d'être centré
- [x] Vérifier pourquoi le script de centrage n'a pas fonctionné pour DashboardScreen
- [x] Appliquer `textAlign: 'center'` au style pageTitle

### B. Modal favoris à améliorer ✅
- [x] Transformer la modal plein écran en menu déroulant (dropdown)
- [x] Structure souhaitée:
  * Header fixe: "Ajouter un Favoris"
  * Zone scrollable: Liste de toutes les pages avec icônes
  * Footer fixe: Bouton "Annuler"
- [x] Réduire la hauteur de la modal (60% au lieu de 80%)

### C. Navigation manquante dans FavoritesBar ✅
- [x] Implémenter la navigation quand on clique sur un favori
- [x] Utiliser onNavigate(pageIndex) pour changer de page
- [x] La navigation est déjà implémentée dans handleFavoritePress
- [x] onNavigate est bien passé depuis AppNavigator (ligne 64)

### D. Widgets Tâches et Messages ✅
- [x] Mettre les 2 widgets côte à côte (layout horizontal 50/50)
- [x] Widget Tâches: Titre "Tâches" centré + compteur + clic → navigation
- [x] Widget Messages: Titre "Messages" centré + compteur + clic → navigation
- [x] Enlever le texte superflu ("à faire aujourd'hui")

### E. Widget Événements ✅
- [x] Ajouter filtre Jour/Semaine fonctionnel
- [x] Mode Jour: Afficher événements du jour uniquement
- [x] Mode Semaine: Afficher événements de la semaine (lundi-dimanche)
- [x] Limiter à 3 événements visibles + scroll si plus
- [x] Clic sur un événement → Navigation vers Calendrier sur le jour concerné

### F. Widget Anniversaires (nouveau) ✅
- [x] Créer le widget Anniversaires
- [x] Afficher les 3 prochains anniversaires
- [x] Format: Nom + Date + Âge (si disponible)
- [x] Clic sur un anniversaire → Navigation vers Calendrier sur le jour concerné
- [x] Icône: 🎂
- [x] Widget déjà parfaitement implémenté dans DashboardScreen

### G. Navigation générale ✅
- [x] S'assurer que tous les widgets redirigent correctement vers les pages
- [x] Tous les widgets ont leur navigation implémentée (onNavigate)
- [ ] Tester la navigation depuis chaque widget sur appareil


---

## 🐛 BUGS NAVIGATION - 11 FÉV 2026 14:59

### Bugs critiques de navigation ✅
- [x] Menu hamburger : S'ouvre mais ne navigue pas quand on clique sur une page (le menu se ferme sans changer de page)
- [x] Favoris : Aucune navigation au clic (appui court ne fait rien)
- [x] Widget Tâches : Aucune navigation au clic
- [x] Widget Messages : Aucune navigation au clic
- [x] Widget Événements : Aucune navigation au clic sur un événement
- [x] Swipe gauche/droite fonctionne correctement ✅
- [x] Solution : useEffect dans CircularPager pour écouter initialIndex

### Problème d'affichage ✅
- [x] Widget Anniversaires : Invisible (ne s'affiche pas sur la page Accueil)
- [x] Solution : Toujours afficher le widget, même si vide avec message

### Améliorations texte/design ✅
- [x] Changer "Événements à venir" en "Événements" (car mode semaine inclut passé)
- [x] Réduire la taille des widgets Tâches et Messages (padding 12, minHeight 100)
- [x] Améliorer le texte des widgets Tâches et Messages ('Tâches du jour', 'Messages non lus')
- [x] Réduire taille icônes (24px), police titre (12px), compteur (28px)

### Diagnostic
- Swipe fonctionne → CircularPager OK
- Menu hamburger ne log plus rien → Fonction navigation pas appelée
- Problème probable : Synchronisation Drawer ↔ CircularPager cassée


---

## 🎨 AMÉLIORATIONS UX NAVIGATION - 11 FÉV 2026 15:30

### Navigation icône utilisateur
- [ ] Clic sur icône/nom utilisateur dans header → Navigation vers page Accueil

### Transition fade pour masquer défilement
- [ ] Ajouter fade out/in lors de la navigation (hamburger, favoris, widgets)
- [ ] Masquer le défilement rapide des pages intermédiaires
- [ ] Durée transition: 0.3s (cohérence UI)

### Optimisation rechargement circulaire
- [ ] Corriger le rechargement visible page 13→1 et 1→13
- [ ] Optimiser le "saut" du système circulaire

### Problèmes identifiés
- ❌ Défilement rapide visible quand on clique (pas élégant)
- ❌ Rechargement complet visible en boucle circulaire 13↔1
- ❌ Icône utilisateur non cliquable


---

## 🚀 FONCTIONNALITÉS FUTURES - TÂCHES

### Système de niveaux d'urgence (comme webview)
- [ ] 3 niveaux de tâches : Urgent, Moyen, Normal
- [ ] Couleur de carte selon niveau d'urgence
  - Rouge : Urgent
  - Orange/Jaune : Moyen
  - Vert : Normal

### Carte spéciale tâches urgentes déléguées
- [ ] Carte rouge dédiée sur l'Accueil
- [ ] Afficher uniquement les tâches urgentes déléguées à quelqu'un
- [ ] Alerte visuelle forte (rouge vif)

### Intégration Dashboard
- [ ] Widget Tâches : Couleur dynamique selon urgence des tâches en cours
- [ ] Compteur par niveau d'urgence (optionnel)
- [ ] Filtre rapide par niveau d'urgence

### Notes de conception
- Inspiration : Système webview avec 3 niveaux
- Priorité : Tâches urgentes déléguées (carte rouge)
- Design : Cohérence avec le système de couleurs actuel


---

## 📅 PLAN COMPLET - AMÉLIORATION CALENDRIER

### Phase 1 : Vues multiples (PRIORITÉ HAUTE) 🎯
**Objectif :** Offrir 4 modes de visualisation

#### A. Toggle vues (header)
- [x] Ajouter toggle 4 options : Mois / Semaine / Jour / Agenda
- [x] Design : Onglets horizontaux scrollables
- [x] Persistance : Sauvegarder la vue préférée (AsyncStorage)

#### B. Vue Mois (déjà présente) ✅
- [x] Grille calendrier classique
- [ ] Améliorer : Highlight jour actuel (cercle violet)
- [ ] Améliorer : Indicateurs visuels événements (points colorés)

#### C. Vue Semaine (à créer)
- [ ] 7 colonnes (Lun-Dim)
- [ ] Timeline horaire verticale (00h-23h)
- [ ] Événements positionnés selon heure de début
- [ ] Scroll vertical pour naviguer dans les heures
- [ ] Swipe horizontal pour changer de semaine

#### D. Vue Jour (✅ créée)
- [x] Une seule colonne
- [x] Timeline horaire détaillée (00h-23h, par tranches de 30min)
- [x] Événements empilés avec durée visuelle (hauteur dynamique)
- [x] Scroll vertical pour naviguer dans la journée
- [x] Navigation flèches pour changer de jour
- [x] Affichage "Aujourd'hui" si jour actuel

#### E. Vue Agenda (✅ créée)
- [x] Liste scrollable d'événements à venir
- [x] Groupement par jour (headers de date)
- [x] Format : Date + Heure (HH:mm) + Titre + Catégorie (icône + couleur)
- [x] Filtre événements futurs uniquement
- [x] Clic sur événement → Modal détails/modification

---

### Phase 2 : Améliorations visuelles (PRIORITÉ HAUTE) 🎨

#### A. Highlight jour actuel
- [ ] Vue Mois : Cercle violet autour de la date
- [ ] Vue Semaine : Colonne avec fond légèrement coloré
- [ ] Vue Jour : Indicateur "Aujourd'hui" en haut
- [ ] Vue Agenda : Header "Aujourd'hui" en violet

#### B. Indicateurs événements
- [ ] Vue Mois : Points colorés sous les dates (max 3 visibles)
- [ ] Couleur selon catégorie événement
- [ ] Si plus de 3 événements : "+X" en gris

#### C. Affichage heures précises
- [ ] Toujours afficher minutes (HH:mm) pas seulement HH:00
- [ ] Format 24h
- [ ] Cohérence dans toutes les vues

---

### Phase 3 : Filtres et recherche (PRIORITÉ MOYENNE) 🔍

#### A. Filtres par catégorie
- [ ] Bouton "Filtres" dans header
- [ ] Modal avec checkboxes pour chaque catégorie
  - [ ] 🍽️ Repas
  - [ ] 🎂 Anniversaire
  - [ ] 💼 Travail
  - [ ] ❤️ Personnel
  - [ ] ⚽ Sport
  - [ ] 📅 Autre
- [ ] Appliquer filtres à toutes les vues
- [ ] Persistance des filtres sélectionnés

#### B. Filtre événements privés
- [ ] Toggle "Afficher événements privés" (si user a accès)
- [ ] Par défaut : Afficher tous les événements

#### C. Recherche événements
- [ ] Barre de recherche dans header
- [ ] Recherche par titre/description
- [ ] Résultats en vue Agenda

---

### Phase 4 : Anniversaires automatiques (PRIORITÉ MOYENNE) 🎂

#### A. Synchronisation membres famille
- [ ] Détecter membres avec date de naissance renseignée
- [ ] Créer automatiquement événements anniversaire annuels
- [ ] Catégorie : Anniversaire (🎂)
- [ ] Titre : "Anniversaire de [Prénom]"
- [ ] Rappel : 1 jour avant (par défaut)

#### B. Gestion anniversaires
- [ ] Événements anniversaire marqués comme "automatiques"
- [ ] Modification possible (titre, rappel)
- [ ] Suppression = masquer (pas supprimer définitivement)
- [ ] Réapparaître chaque année

#### C. Widget Dashboard
- [ ] Afficher prochains anniversaires (déjà présent)
- [ ] Clic → Navigation vers Calendrier sur le jour de l'anniversaire

---

### Phase 5 : Import calendrier externe (PRIORITÉ BASSE) 📥

#### A. Import URL (ICS/iCal)
- [ ] Paramètres → "Importer calendrier externe"
- [ ] Input URL calendrier (Google Calendar, Outlook, etc.)
- [ ] Validation format ICS
- [ ] Import événements dans base de données

#### B. Synchronisation
- [ ] Option "Synchroniser automatiquement" (quotidien)
- [ ] Marquer événements importés comme "externes"
- [ ] Événements externes en lecture seule (pas modifiables)

#### C. Gestion imports
- [ ] Liste calendriers importés
- [ ] Supprimer un calendrier importé
- [ ] Rafraîchir manuellement

---

### Phase 6 : Améliorations UX (PRIORITÉ BASSE) ✨

#### A. Création rapide événement
- [ ] Appui long sur une date → Créer événement
- [ ] Pré-remplir date/heure selon vue
- [ ] Modal création simplifiée

#### B. Drag & Drop (optionnel)
- [ ] Vue Semaine/Jour : Déplacer événement par drag
- [ ] Modifier heure de début en glissant
- [ ] Confirmation avant sauvegarde

#### C. Notifications intelligentes
- [ ] Rappels configurables par défaut (Paramètres)
- [ ] Appliquer rétroactivement aux événements existants
- [ ] Résumé quotidien par email (optionnel)

---

### Phase 7 : Calendrier intime (FONCTIONNALITÉ FUTURE) 🔒

**Note :** Réservé pour plus tard, activation depuis Paramètres

#### A. Activation
- [ ] Paramètres → "Calendrier intime"
- [ ] Popup consentement (Accept/Refuse)
- [ ] Si refuse → Désactiver automatiquement
- [ ] Disponible uniquement si user est femme

#### B. Fonctionnalités
- [ ] Suivi cycles menstruels
- [ ] Prédictions périodes futures
- [ ] Historique modifiable/supprimable
- [ ] Données 100% privées (pas partagées famille)

#### C. Intégration
- [ ] Apparaît comme page supplémentaire dans navigation
- [ ] Icône dédiée dans menu hamburger
- [ ] Notifications rappel début cycle

---

## 🎯 ORDRE D'IMPLÉMENTATION RECOMMANDÉ

### Sprint 1 (Essentiel)
1. Highlight jour actuel (vue Mois)
2. Toggle vues (Mois/Semaine/Jour/Agenda)
3. Vue Agenda (liste scrollable)

### Sprint 2 (Important)
4. Vue Semaine (timeline + 7 colonnes)
5. Vue Jour (timeline détaillée)
6. Indicateurs événements (points colorés)

### Sprint 3 (Utile)
7. Filtres par catégorie
8. Anniversaires automatiques
9. Affichage heures précises (HH:mm)

### Sprint 4 (Bonus)
10. Import calendrier externe
11. Recherche événements
12. Création rapide (appui long)

### Sprint 5 (Futur)
13. Calendrier intime (si demandé)

---

## 📝 NOTES TECHNIQUES

### Librairies recommandées
- `react-native-calendars` : Vues calendrier avancées
- `date-fns` : Manipulation dates (déjà présent ✅)
- `react-native-gesture-handler` : Drag & Drop (optionnel)

### Structure fichiers
```
screens/
  CalendarScreen.tsx (vue principale)
  CalendarMonthView.tsx
  CalendarWeekView.tsx
  CalendarDayView.tsx
  CalendarAgendaView.tsx
components/
  EventCard.tsx
  EventModal.tsx
  CategoryFilter.tsx
```

### Base de données
- Table `events` (déjà présente ✅)
- Ajouter champs :
  - `isAutomatic` (boolean) - Pour anniversaires auto
  - `isExternal` (boolean) - Pour imports externes
  - `externalCalendarId` (string) - Lien calendrier source


---

## 🚀 SPRINT 1 - EN COURS

### Corrections immédiates
- [ ] Highlight jour actuel : Fond violet + texte BLANC (pas violet sur violet)
- [ ] Dark mode : Fond sombre + cases grises + texte blanc/beige clair
- [ ] Vérifier traductions FR/EN/DE complètes

### Implémentation
- [ ] Toggle vues (Mois/Semaine/Jour/Agenda)
- [ ] Vue Agenda (liste scrollable)


---

## 🚀 SPRINT 2 - VUES MULTIPLES (Spécifications validées)

### 1. Toggle vues (4 onglets symétriques)
- [ ] Créer composant TabBar avec 4 onglets : Mois | Semaine | Jour | Agenda
- [ ] Positionner en haut du calendrier
- [ ] Style cohérent avec onglets Jour/Semaine du Dashboard
- [ ] État actif visible (fond violet)

### 2. Vue Semaine (Verticale scrollable)
- [ ] Affichage vertical : 7 jours empilés
- [ ] Chaque jour = une section
- [ ] Événements multiples par jour affichés en liste
- [ ] Scroll vertical pour naviguer dans la semaine
- [ ] Header : "Semaine du [date début] au [date fin]"

### 3. Vue Jour (Timeline demi-heure)
- [ ] Timeline verticale : 00:00 → 23:59
- [ ] Créneaux de 30 minutes (48 créneaux/jour)
- [ ] Événements positionnés selon heure de début
- [ ] Hauteur événement = durée
- [ ] Scroll vertical pour voir toute la journée
- [ ] Header : "[Jour] [Date complète]"

### 4. Vue Agenda (Liste groupée par jour)
- [ ] Liste scrollable d'événements
- [ ] Groupement par jour : **Lundi 11 Février 2026**
- [ ] Sous chaque jour : liste des événements
- [ ] Format événement : Heure | Titre | Catégorie (icône colorée)
- [ ] Afficher les 30 prochains jours avec événements
- [ ] Message si aucun événement : "Aucun événement à venir"

### 5. Logique de navigation
- [ ] Clic sur onglet → Change de vue
- [ ] Conserver la date sélectionnée entre les vues
- [ ] Vue Mois : clic sur jour → passe en Vue Jour sur ce jour
- [ ] Vue Semaine : clic sur jour → passe en Vue Jour sur ce jour
- [ ] Vue Agenda : clic sur événement → ouvre modal détails

### 6. Responsive & Performance
- [ ] Optimiser le rendu (VirtualizedList pour Agenda)
- [ ] Transitions fluides entre vues
- [ ] Dark mode pour toutes les vues
- [ ] Traductions FR/EN/DE pour tous les textes

---

**Ordre d'implémentation Sprint 2 :**
1. Toggle 4 onglets (structure de base)
2. Vue Agenda (la plus simple)
3. Vue Semaine (verticale)
4. Vue Jour (timeline demi-heure)
5. Logique navigation entre vues
6. Optimisations finales


## 📋 AMÉLIORATION PAGE TÂCHES - Plan complet

### Analyse comparative React Native vs PWA

**✅ Fonctionnalités présentes dans React Native :**
- Liste des tâches avec scroll
- 3 filtres : Toutes / En cours / Terminées
- Recherche par titre
- Pull-to-refresh
- 3 niveaux de priorité : Urgent (rouge) / Moyen (orange) / Faible (vert)
- 3 statuts : À faire / En cours / Terminée
- Date d'échéance
- Points (récompenses)
- Checkbox pour marquer comme terminée
- Description

**❌ Fonctionnalités manquantes (présentes dans PWA) :**
- Système "Favori" (filtre par favoris + long press pour marquer onglet favori)
- 4ème filtre : "Mes tâches" (assignées à moi)
- Délégation (assigner à un membre)
- Création de tâches (formulaire complet)
- Modification de tâches (dialog avec tous les champs)
- Suppression de tâches (bouton avec confirmation)
- Récurrence (none/daily/weekly/monthly/yearly)
- 4 niveaux de priorité (au lieu de 3) : 🔴 Urgent / 🟠 Haute / 🟡 Moyenne / 🟢 Faible
- Privé/Public (checkbox visibilité)
- Dark mode (ThemedBackground + styles dynamiques)
- Titre centré (PageTitleWithNavigation)
- Bouton "Nouvelle tâche" pour créer
- Dialog détails tâche (avec changement statut direct)
- Tutoriel interactif (bouton "?")
- Date + Heure d'échéance (pas juste date)
- Sauvegarde onglet favori en DB (tasksSelectedList)

### Sprint 1 : Fondations et Dark Mode ✅
**Objectif :** Préparer la base et ajouter le dark mode

- [x] Ajouter dark mode avec useColorScheme()
- [x] Créer fonction getStyles(isDark: boolean) pour styles dynamiques
- [x] Adapter tous les styles existants (backgroundColor, textColor, borderColor)
- [ ] Tester light mode et dark mode
- [x] Centrer le titre "Tâches" (textAlign: 'center')

### Sprint 2 : Création de tâches (formulaire complet)
**Objectif :** Implémenter le formulaire de création avec tous les champs

- [x] Créer state pour dialog création (createDialogOpen)
- [x] Créer formData state avec tous les champs :
  - title (string, requis)
  - description (string, optionnel)
  - assignedTo (number | undefined, dropdown membres)
  - dueDate (Date | undefined)
  - dueTime (string, format HH:MM)
  - recurrence (none/daily/weekly/monthly/yearly)
  - points (number, défaut 10)
  - priority (urgent/high/medium/low au lieu de high/medium/low)
  - isPrivate (boolean)
- [x] Créer bouton "Nouvelle tâche" (violet, avec icône Plus)
- [x] Créer Modal/Dialog avec formulaire complet
- [x] Implémenter picker pour "Assigner à" (récupérer membres via tRPC)
- [x] Implémenter DateTimePicker pour date + heure
- [x] Implémenter picker pour récurrence (5 options)
- [x] Implémenter picker pour priorité (4 niveaux avec emojis)
- [x] Ajouter checkbox "Privé" (Switch)
- [x] Connecter à trpc.tasks.create.useMutation
- [x] Gérer validation (titre requis)
- [x] Afficher Alert succès/erreur
- [ ] Tester création complète

### Sprint 3 : Modification et Suppression
**Objectif :** Permettre édition et suppression des tâches

- [x] Créer state selectedTask pour stocker tâche sélectionnée
- [x] Créer state detailDialogOpen pour dialog détails
- [x] Rendre les tâches cliquables (onPress → ouvrir détails)
- [x] Créer Dialog détails avec :
  - Titre et description
  - Statut
  - Date d'échéance
  - Points
  - Bouton "Modifier"
  - Bouton "Supprimer" (rouge)
- [x] Créer state editFormData pour formulaire modification
- [x] Créer state isEditing pour dialog modification
- [x] Créer Dialog modification (formulaire simplifié, pré-rempli)
- [x] Connecter à trpc.tasks.update.useMutation
- [x] Connecter à trpc.tasks.delete.useMutation
- [x] Ajouter confirmation avant suppression (Alert)
- [ ] Tester modification et suppression

### Sprint 4 : Filtres avancés et Système Favori
**Objectif :** Ajouter filtre "Mes tâches" et système favori

- [x] Ajouter 4ème filtre "Mes tâches" (tasks assignées à currentUser)
- [ ] Récupérer currentUser via trpc.auth.me.useQuery() - TODO
- [x] Créer state favoriteFilter
- [x] Implémenter long press sur onglets (500ms)
- [ ] Ajouter animation progression long press (barre ou cercle) - TODO
- [x] Marquer onglet comme favori (étoile ⭐)
- [ ] Sauvegarder favori en AsyncStorage - TODO
- [ ] Charger onglet favori au démarrage - TODO
- [ ] Afficher tooltip explicatif première fois (5 secondes) - TODO
- [ ] Tester système favori complet

### Sprint 5 : Récurrence et Date/Heure
**Objectif :** Implémenter récurrence et sélection heure

- [x] Ajouter champ recurrence dans formulaire création (déjà fait Sprint 2)
- [x] Ajouter champ recurrence dans formulaire modification (déjà fait Sprint 3)
- [x] Créer picker récurrence (5 options avec emojis) (déjà fait Sprint 2)
- [x] Implémenter DateTimePicker natif pour date + heure (déjà fait Sprint 2)
- [x] Afficher heure dans liste tâches (format HH:mm) (déjà fait Sprint 2)
- [x] Récurrence et date/heure complètement implémentés

### Sprint 6 : 4 niveaux de priorité
**Objectif :** Passer de 3 à 4 niveaux de priorité (✅ Déjà implémenté Sprint 2)

- [x] Modifier type priority : "urgent" | "high" | "medium" | "low"
- [x] Modifier getPriorityColor() pour 4 niveaux :
  - urgent: #dc2626 (rouge foncé) 🔴
  - high: #f59e0b (orange) 🟠
  - medium: #fbbf24 (jaune) 🟡
  - low: #10b981 (vert) 🟢
- [x] Modifier getPriorityLabel() pour 4 niveaux
- [x] Mettre à jour picker priorité (4 options avec emojis)
- [x] Tester affichage 4 niveau### Sprint 7 : Tutoriel et Polissage final
**Objectif :** Ajouter tutoriel interactif et finaliser

- [x] Créer modal Tutorial
- [x] Ajouter bouton "?" dans header (cercle violet)
- [x] Créer 4 étapes tutoriel :
  - [x] Création tâche (10 champs)
  - [x] Filtres (4 onglets)
  - [x] Système favori (long press 500ms)
  - [x] Modification/Suppression
- [x] Navigation Précédent/Suivant/Terminé
- [x] Progress indicator (1/4, 2/4, etc.)
- [x] Dark mode complet
- [ ] Sauvegarder "tutoriel vu" dans AsyncStorage - TODO
- [ ] Afficher automatiquement au premier lancement - TODO techniques importantes :

**Composants React Native à utiliser :**
- Modal ou Dialog natif pour formulaires
- Picker ou Select pour dropdowns
- DateTimePicker (@react-native-community/datetimepicker)
- Switch pour checkbox Privé
- TouchableOpacity pour boutons et long press
- ActivityIndicator pour loading
- RefreshControl pour pull-to-refresh

**Mutations tRPC à utiliser :**
- trpc.tasks.create.useMutation()
- trpc.tasks.update.useMutation()
- trpc.tasks.delete.useMutation()
- trpc.tasks.complete.useMutation()
- trpc.family.members.useQuery() (pour dropdown assignation)
- trpc.auth.me.useQuery() (pour "Mes tâches")

**Stockage local :**
- AsyncStorage pour favoriteTab
- AsyncStorage pour "tutoriel vu"

**Ordre de priorité recommandé :**
1. Sprint 1 (Dark mode) - Base visuelle
2. Sprint 2 (Création) - Fonctionnalité critique
3. Sprint 3 (Modification/Suppression) - Fonctionnalité critique
4. Sprint 6 (4 niveaux priorité) - Amélioration rapide
5. Sprint 4 (Filtres + Favori) - UX avancée
6. Sprint 5 (Récurrence) - Feature avancée
7. Sprint 7 (Tutoriel) - Polissage final


## 🌙 CORRECTION DARK MODE CALENDRIER - Sprint 1 Tâches

**Problème :** Le Calendrier restait en mode clair même avec dark mode activé

**Cause :** pageTitleContainer avait backgroundColor fixé en '#fff' (ligne 603)

**Solution appliquée :**
- [x] Corriger pageTitleContainer backgroundColor : `isDark ? '#1f2937' : '#fff'`
- [x] Corriger borderBottomColor : `isDark ? '#374151' : '#e5e7eb'`

**Résultat attendu :**
- Fond noir (#000000) en dark mode
- Header gris foncé (#1f2937)
- Cases grises (#1a1a1a)
- Texte blanc (#ffffff)
- Couleurs conservées (violet pour jour actuel)



## 🌙 CORRECTION DARK MODE URGENT - TOUTES LES PAGES

**Problème :** Dark mode pas assez contrasté, cartes et texte peu visibles

**Nouvelle palette dark mode (stricte) :**
- [ ] Fond écran : #000000 (noir pur)
- [ ] Cartes/Containers principaux : #2a2a2a (gris clair visible)
- [ ] Cartes secondaires/Headers : #1f2937 (gris moyen)
- [ ] Bordures : #374151 (gris bordure)
- [ ] Texte principal : #ffffff (blanc pur)
- [ ] Texte secondaire : #d1d5db (gris très clair)
- [ ] Inputs fond : #374151 (gris foncé)
- [ ] Inputs texte : #ffffff (blanc)
- [ ] Accents violet : #7c3aed (conservé)

**Pages à corriger :**
- [ ] CalendarScreen.tsx
- [ ] TasksScreen.tsx
- [ ] HomeScreen.tsx
- [ ] ProfileScreen.tsx
- [ ] FamilyScreen.tsx
- [ ] Toutes les autres pages

**Règle stricte :** 
- Fond noir #000000
- Cartes grises #2a2a2a
- Texte blanc #ffffff
- Contraste élevé partout


## 🎨 CONTEXT GLOBAL DARK MODE

**Objectif :** Créer un Context global pour gérer le dark mode dans toute l'app

- [ ] Créer contexts/ThemeContext.tsx
- [ ] State darkMode (boolean)
- [ ] AsyncStorage persistance (clé: 'dark_mode_enabled')
- [ ] Hook useTheme() pour accès facile
- [ ] Wrapper App.tsx avec ThemeProvider
- [ ] Modifier tous les écrans :
  - [ ] CalendarScreen.tsx
  - [ ] TasksScreen.tsx
  - [ ] HomeScreen.tsx
  - [ ] SettingsScreen.tsx
  - [ ] ProfileScreen.tsx
  - [ ] FamilyScreen.tsx
  - [ ] Tous les autres écrans
- [ ] Connecter toggle SettingsScreen au Context
- [ ] Tester changement dark mode en temps réel

## CalendarScreen - Refonte visuelle et fonctionnelle (séance 02/03/2026)
- [x] Corriger erreur "Text strings must be rendered"
- [x] Dark mode : contraste strict (texte blanc sur fond sombre)
- [x] Traductions complètes FR/EN/DE pour tous les textes
- [ ] Icônes vues améliorées : 30 (mois), 7 (semaine), 1 (jour), agenda
- [ ] Header : boutons Import, Abonnement URL, Export calendrier
- [ ] Liste d'événements filtrée sous le calendrier (filtre mois/semaine)
- [ ] Option "More" ouvrant une modal scrollable pour les événements supplémentaires

## CalendarScreen - Améliorations visuelles (03/03/2026)
- [x] Supprimer les textes sous les icônes Import/Abo/Export/Filtres
- [x] Uniformiser les boutons à 25% de largeur chacun
- [x] Import + Export côte à côte
- [x] Trouver une meilleure icône pour Abo (pas cloche)
- [x] Bande des icônes calendrier 30/7/1 en rouge au lieu de violet
- [x] Mois en cours centré
- [x] Flèches navigation aux extrémités de l'écran avec padding identique
- [x] Pas de scroll sur la vue mois (calendrier fixe)
- [ ] Header sticky : calendrier scroll derrière la barre des icônes vues
- [x] Corriger erreur "Text strings must be rendered"
- [x] Remplacer les boutons texte par des icônes dans TOUS les modaux

## 📅 2026-04-02 — Refonte complète TasksScreen (webview parity)

- [x] Corriger bug calendrier : grille mensuelle avec jours hors-mois visibles
- [x] Traductions complètes FR/EN/DE pour CalendarScreen et TasksScreen
- [x] Dropdown catégorie + DatePicker/TimePicker natifs dans CalendarScreen
- [x] Mettre à jour types.ts avec routes tRPC complètes (postpone, toggleFavorite, updatePriorities)
- [x] Réécrire TasksScreen.tsx avec toutes les fonctionnalités webview :
  - Section "Aujourd'hui" (bandeau violet, collapsible)
  - Section "À venir" (groupée par date, collapsible)
  - Filtres : En cours / Terminées / Mes tâches
  - Favoris (⭐ toggle sur les tâches)
  - Reporter une tâche (postpone)
  - Changer le statut depuis le détail (dropdown)
  - Récurrence dans la modification
  - useAuth pour "Mes tâches" (vrai user ID)
  - trpc.utils pour invalidation cache
  - Priorité 'urgent' | 'high' | 'medium' | 'low'
  - Status 'todo' | 'inProgress' | 'completed'
  - Points affichés et récompense à la complétion
  - Modaux pickers partagés création/modification
  - Formulaire partagé TaskForm pour DRY
  - Dark mode complet

## Bugs et améliorations (18 avril 2026)
- [x] Fix repas : ingrédients sauvegardés dans notes (format structuré "Ingrédients :\n• ...")
- [x] Fix repas : ajouter aux courses depuis le champ ingredients (pas seulement notes)
- [x] Fix repas : import depuis historique reprend les ingrédients du repas original
- [x] Fix calendrier : correction id→eventId dans updateEvent (cause du blocage)
- [x] Fix guide démarrage : resetOnboarding() dans AuthContext, guide s'affiche immédiatement
- [x] Fix Note app : utiliser market:// au lieu de https:// pour revenir dans l'app
- [x] Fix JSON Parse error Google Sign-In (double /api dans l'URL corrigé)
- [x] Fix notifications push Courses : shopping_item retiré de noPushTypes
- [x] Recherche recettes : note informative langue anglaise + rappel import URL Marmiton

## Bugs et améliorations (18 avr. 2026 - session 2)

- [ ] Fix session 30j : token non persistant, MDP redemandé après quelques minutes
- [ ] Fix LoginScreen : boutons Google/Apple style natif (fond blanc, bordure, logo couleur)
- [ ] Fix RegisterScreen : scroll bloqué quand clavier ouvert (MDP, confirmation, bouton S'inscrire inaccessible)
- [ ] Fix RegisterScreen : validation format email
- [ ] Fix RegisterScreen : supprimer boutons Manus et Microsoft
- [ ] Fix onboarding : s'affiche à chaque saisie de MDP (ne doit s'afficher qu'à la 1ère connexion)
- [ ] Fix onboarding : au relancement depuis Paramètres, scroll commence par la fin au lieu du début
- [ ] Fix Messages Groupes : style bulles différent de Général (avatar extérieur, message collé bord)
- [ ] Fix Messages Groupes : réactions style différent de Général

## Freemium — Restrictions plan gratuit (session 2026-07-20)
- [x] Créer composant FreemiumLimitModal (pop-up limite atteinte + bouton upgrade)
- [x] Créer composant PremiumOverlay (overlay modules premium-only)
- [x] Ajouter traductions freemium dans fr.json, en.json, de.json
- [x] TasksScreen : limite 5 tâches actives sur plan gratuit
- [x] NotesScreen : limite 5 notes sur plan gratuit
- [x] ShoppingScreen : limite 20 articles actifs sur plan gratuit
- [x] MembersScreen : limite 2 membres actifs sur plan gratuit
- [x] BudgetScreen : PremiumOverlay (module premium-only)
- [x] MealsScreen : PremiumOverlay (module premium-only)
- [x] RewardsScreen : PremiumOverlay (module premium-only)
- [x] RequestsScreen : PremiumOverlay (module premium-only)
- [x] CalendrierIntimeScreen : PremiumOverlay (module premium-only)

## Accueil — résumé individuel et changement de cercle (17 août 2026)
- [x] Remplacer les initiales de la carte « Aujourd’hui chez nous » par les avatars personnalisés cliquables.
- [x] Ajouter un résumé individuel avec tâches du jour, points gagnés, événements et réussites.
- [x] Fermer la fenêtre par appui hors de celle-ci ou par la croix centrée en bas.
- [x] Dédupliquer les avatars pendant un changement de cercle pour supprimer l’avertissement de clé React dupliquée.
- [x] Ajouter les traductions FR/EN/DE et la couverture Vitest correspondante.
- [x] Aérer les avatars de l’Accueil, supprimer la formule de salutation et placer « Aujourd’hui chez nous » près du nom du cercle. Supersédé ensuite par la salutation « Bonsoir » sans prénom, à la demande utilisateur.
- [x] Réviser la carte Accueil : conserver « Bonsoir » sans prénom, afficher « Aujourd’hui chez les {{cercle}} » et disposer des avatars agrandis en une ou deux lignes équilibrées.
- [x] Remplacer le doublon « À venir » par un prochain rendez-vous contextuel et réserver la liste aux événements du jour.
- [x] Rétablir le filtre Aujourd’hui/Semaine avec trois événements maximum, en excluant le prochain rendez-vous déjà mis en avant.
- [x] Éliminer les clés React dupliquées de toutes les listes rendues au changement de cercle, pas seulement de la rangée d’avatars de l’Accueil.
- [x] Simplifier l’en-tête du résumé membre : nom complet en titre, puis « Aujourd’hui » en sous-titre.
- [x] Afficher les résumés membres comme des cartes empilées et permettre le passage au membre voisin par balayage horizontal, sans changer la fermeture.
- [x] Restaurer la taille de la carte principale et rendre le balayage horizontal fiable malgré le contenu défilant du résumé.
- [x] Moderniser les cartes de tâches avec avatar responsable, progression et hiérarchie visuelle plus chaleureuse.
- [x] Ajouter une validation de tâche instantanée avec coche élastique, gain de points animé, vibration courte et célébration discrète pour les tâches importantes.
- [x] Mettre en avant une vitrine de récompenses avec solde, objectif atteignable et jauges de progression familiales.
- [x] Mettre en évidence les récompenses disponibles avec un déverrouillage discret et des cartes plus chaleureuses.
- [x] Adoucir les transitions et les repères personnels du Calendrier sans modifier les flux Google ni ICS.
- [x] Enrichir Courses et Repas avec une progression visuelle simple et des repères culinaires chaleureux.
- [x] Faire évoluer Famille en une page « notre tribu » valorisant les membres et leurs réussites.
- [ ] Corriger la connexion Metro Android pour éviter le timeout du build de développement.
- [x] Aligner les avatars de l’Accueil à gauche sur une ligne adaptable et simplifier la salutation selon l’heure du système.
- [x] Rendre le gain de points de validation plus grand et lisible jusque vers le compteur de points du haut.
- [x] Centrer les avatars de l’Accueil indépendamment de leur nombre, avec retour à la ligne équilibré.
- [x] Animer le compteur global de points après la validation au lieu de faire voyager artificiellement les points dans la carte.
- [x] Déduire le gain du compteur global lors de la réactivation d’une tâche.
- [x] Afficher une célébration de premier plan lorsqu’une récompense devient nouvellement disponible après une tâche.
- [x] Effacer le feedback de validation après son animation afin qu’il ne se rejoue jamais lors d’un simple clic ultérieur.
- [x] Empêcher une tâche du jour ou en retard d’être rendue une seconde fois dans la liste générale après réactivation.
- [ ] Harmoniser Messages, Notes, Demandes, Budget et Réglages avec des états lisibles et des actions visibles sans changer leurs règles métier.
- [x] Mémoriser les filtres et regroupements de Notes et Demandes afin de préserver la fluidité des listes lors des interactions.
- [x] Afficher un compteur discret par statut dans les filtres de Demandes pour rendre les actions en attente immédiatement visibles.
- [x] Corriger le centrage réel du groupe complet d’avatars dans la carte Accueil.
- [x] Vérifier et corriger les traductions FR/EN/DE de toutes les nouvelles jauges de tâches, récompenses, courses et repas.
- [x] Auditer les appels, mutations et listes des parcours les plus lents afin de prioriser les gains de réactivité : Courses, Messages, Notes, Demandes et Calendrier refont actuellement une requête complète après plusieurs actions simples.
- [x] Vérifier que validation et réactivation de tâches répondent déjà visuellement sans attendre le serveur, avec annulation en cas d’échec.
- [ ] Étendre les mises à jour optimistes aux actions fréquentes au-delà des tâches.
- [x] Vérifier le cache local persistant et l’affichage progressif des données utiles : React Query est restauré depuis AsyncStorage avec réseau offline-first.
- [x] Vérifier l’hydratation dès l’ouverture des dernières tâches, événements, messages et courses depuis AsyncStorage, puis leur actualisation discrète en arrière-plan.
- [ ] Virtualiser les listes longues et mesurer les améliorations perçues avant les tests Android et iOS.
- [ ] Vérifier que les listes à fort volume de tâches, messages, agenda et courses rendent uniquement les lignes visibles.
- [x] Virtualiser l’onglet Terminé des tâches afin que les centaines de tâches achevées ne soient plus rendues d’un seul coup.
- [x] Identifier et supprimer le délai perceptible encore visible pendant les interactions manuelles du Calendrier.
- [x] Identifier et réduire le délai de plusieurs secondes au passage entre les vues Jour et Liste du Calendrier.
- [x] Empêcher qu’un événement Google synchronisé soit importé deux fois.
- [x] Sérialiser la synchronisation d’un même calendrier Google et dédupliquer les UID existants avant insertion.
- [x] Agrandir et fiabiliser les zones tactiles des actions de courses pour une réaction au premier appui.
- [ ] Mesurer le nombre d’événements et de cartes réellement rendus lors des vues Jour et Liste pour cibler la cause du délai.
- [ ] Virtualiser la vue Liste et éviter le rendu simultané des vues Calendrier non actives.
- [ ] Ajouter une instrumentation de développement pour les actions dont la réponse dépasse le seuil perceptible.
- [ ] Restaurer les données du cercle actif avant le réseau et maintenir les boutons utilisables pendant la synchronisation silencieuse.
- [x] Conserver le cache local au moins sept jours et le restaurer avant la première requête réseau de l’application.
- [x] Ne pas vider le cache React Query lors de la restauration initiale du jeton, tout en le vidant à une vraie connexion ou déconnexion.
- [x] Précharger en arrière-plan tâches, événements, messages, courses et membres dès la connexion ou le changement de cercle.
- [x] Remplacer le skeleton d’Accueil par un fond neutre et un indicateur de chargement compact jusqu’aux données essentielles.
- [x] Afficher une barre de progression courte avec une animation familiale discrète de verre qui se remplit pendant le chargement initial.
- [x] Afficher les messages de chargement successifs, le verre violet à vague et bulles jusqu’à 90 %, puis la finalisation rapide « Tout est prêt ✓ ».
- [x] Ajouter en FR/EN/DE tous les messages successifs de la progression de chargement de l’Accueil.
- [x] Afficher les étapes 0–20, 20–40, 40–60, 60–80, 80–95 et 100 % selon les libellés familiaux validés par l’utilisateur.
- [x] Utiliser la série retenue « Recherche des chaussettes perdues… » jusqu’à « Mission accomplie ! 💜 » comme contenu de progression principal.
- [ ] Garantir une réponse visuelle immédiate sur les actions de tâches, messages et calendrier, avec synchronisation serveur en arrière-plan et annulation seulement en cas d’échec.
- [x] Afficher immédiatement un message en cours d’envoi, le réconcilier au succès serveur et le retirer avec une erreur claire en cas d’échec.
- [x] Afficher immédiatement les créations, modifications et suppressions d’événements dans le calendrier, puis réconcilier la liste après réponse serveur.
- [x] Afficher immédiatement l’ajout, la coche et la suppression d’un article de courses, avec retour arrière en cas d’échec.
- [x] Remplacer la salutation horaire de l’Accueil par Salut/Hello/Hallo avec le prénom, dans les trois langues.
- [x] Remplacer le libellé allemand de l’Accueil « Startseite » par « Home ».
- [x] Garder le verre de chargement visible assez longtemps pour que les messages familiaux puissent être lus, sans masquer indéfiniment l’Accueil.
- [x] Régler la transition de chargement à environ deux secondes par étape, soit environ dix secondes avant l’ouverture de l’Accueil, sans dépendre d’une synchronisation réseau.
- [ ] Ne révéler le tableau de bord qu’après disponibilité de l’avatar et du logo du profil, du solde de points, des événements du calendrier et des données essentielles de l’Accueil.
- [ ] Éviter toute carte skeleton résiduelle du Calendrier et tout emplacement visuel vide à la première ouverture de l’Accueil.
- [x] Corriger le libellé pluriel du badge de Récompenses et le centrer dans une largeur adaptative à la carte violette.
- [x] Afficher le verre comme un écran blanc cassé plein écran couvrant l’en-tête, « Accueil » et le nom du cercle jusqu’à la fin de la séquence.
- [x] Déplacer le verre hors de DashboardScreen et au-dessus de la coque authentifiée afin que la barre système, l’en-tête violet, avatar, points et sélecteur de cercle soient invisibles pendant le chargement.
- [x] Ne révéler avatar, points, calendrier et contenu de l’Accueil qu’après la séquence complète du verre.
- [x] Afficher le logo FRI2PLAN seul sur fond blanc cassé pendant environ trois secondes, avec un zoom respirant sans spinner.
- [x] Enchaîner le fondu du logo à la séquence du verre sans faire réapparaître l’interface entre les deux étapes.
- [x] Identifier pourquoi la première donnée du Calendrier n’apparaît qu’après plusieurs dizaines de secondes malgré le cache persistant.
- [x] Conserver le cache local utile à la déconnexion pour le même compte, avec une validation de propriétaire avant le rendu et un dernier cercle actif propre à chaque utilisateur.
- [ ] Scinder les clés React Query dépendantes d’un cercle afin qu’un changement de cercle n’affiche jamais une donnée brièvement issue du cache de l’autre cercle.
- [ ] Étudier l’enregistrement d’une recette importée avec URL source, ingrédients et marche à suivre consultable lors des réutilisations.
- [ ] Étudier des modèles de tâches familiaux standards, proposés à la première connexion et réutilisables ultérieurement sans imposer de tâches à la famille.
- [x] Diagnostiquer et corriger le crash Android natif `ReactActivityDelegate.onUserLeaveHint` lors du démarrage ou de la mise en pause du client de développement.
- [ ] Reconstruire puis tester le client de développement Android sur le Samsung afin de valider le démarrage et le retour depuis l’arrière-plan.
- [x] Réparer la syntaxe du patch React Native afin que `npm install` applique correctement le correctif Android via patch-package sur Windows.
- [x] Rendre l’onboarding de première connexion opaque sur fond blanc cassé, avec des actions Suivant et Passer faciles à utiliser.
- [x] À la fin ou au passage de l’onboarding, afficher successivement le logo FRI2PLAN animé, le verre familial, puis l’application sans chevauchement visuel.
- [x] Corriger le compteur du cercle Ixari afin qu’il déduplique les membres et affiche les 5 membres réels après la réassociation de Benjamin.
- [x] Supprimer le doublon du bouton « Passer » dans l’onboarding et conserver une action de passage large en bas.
- [x] Empêcher le logo et le verre de démarrer derrière l’onboarding afin que « Terminer » révèle immédiatement l’intro complète.
- [x] Donner au verre violet un bord supérieur, un reflet et une base pour une silhouette plus proche d’un vrai verre minimaliste.
- [x] Conserver l’URL source d’une recette importée et la rendre accessible lors de la consultation ou réutilisation du repas, sans imposer une extraction fragile de la méthode.
- [x] Auditer l’isolation des événements entre les cercles Ixari et Contemporains 75 pour confirmer qu’un utilisateur multi-cercle ne voit que le cercle actif.
- [x] Auditer le cloisonnement par cercle de tous les modules familiaux : messages, notes, repas, tâches, courses, demandes, récompenses et calendrier.
- [x] Décider et implémenter une règle explicite pour un utilisateur multi-cercle : cloisonnement strict du cercle actif ou vue consolidée clairement identifiée, jamais un mélange implicite.
- [x] Imposer le cloisonnement strict : synchroniser le cercle actif par utilisateur avec l’en-tête tRPC et purger les caches familiaux au changement de cercle.
- [x] Ajouter un accès visible et sûr « Voir la recette » à l’URL source conservée sur les repas importés ou réutilisés.
- [ ] Regrouper les corrections JavaScript validées dans une OTA de production après test complet sur le client de développement, puis mettre le chantier en pause.
- [ ] Inclure dans cette OTA de production l’ensemble du lot validé : expérience cosy, animations, cache, réactivité, onboarding, logo, verre familial, récompenses, repas et isolement des cercles.
- [x] Garantir que la suppression d’un abonnement ICS efface tous les événements portant son `calendarSubscriptionId` avant toute réimportation.
- [x] Garantir que la suppression d’un abonnement ICS efface tous les événements portant son `calendarSubscriptionId` avant toute réimportation.
- [ ] Vérifier après le déploiement Railway que la suppression du calendrier Benjamin retire effectivement `On-Ice Home` avant toute réimportation.
- [x] Identifier puis supprimer de manière ciblée l’événement ICS orphelin `On-Ice Home` resté après la suppression historique de l’abonnement Benjamin.
- [x] Distinguer une donnée événement résiduelle en cache mobile d’une ligne réellement présente en base avant tout nettoyage ICS.
- [x] Rafraîchir immédiatement le compteur d’événements et le statut vert d’un abonnement ICS après sa synchronisation réussie.
- [ ] Corriger le calcul des rappels ICS pour déclencher à l’heure affichée moins le délai personnel, sans décalage de fuseau horaire.
- [x] Corriger le test serveur de rappel immédiat afin qu’il crée une date locale cohérente avec la timezone de l’utilisateur.
- [ ] Valider sur le calendrier Benjamin la suppression couplée abonnement ICS + événements associés avant de nettoyer les deux autres abonnements.
- [ ] Après validation explicite, supprimer puis réimporter séparément les deux autres abonnements ICS en contrôlant à chaque fois le nombre d’événements et l’absence de doublons.
- [x] Corriger le compteur de membres du header afin qu’il déduplique et filtre les membres du cercle actif, comme l’onglet Membres.
- [x] Remplacer la source du dénominateur du header par la liste dédupliquée des membres réels du cercle actif, indépendamment des entrées de points historiques.
- [x] Éliminer l’avertissement React de clé `7177701` dupliquée lors du changement de cercle, en rendant chaque clé unique dans son contexte de rendu.
- [x] Afficher un écran blanc cassé avec logo FRI2PLAN et indicateur de chargement compact pendant le changement de cercle, au lieu de l’écran transitoire « Créer une famille / Rejoindre un cercle ».
- [x] Tracer puis corriger l’export FRI2PLAN vers Google qui décale certains événements de deux heures, sans modifier les données de rappel locales existantes.
- [x] Désactiver le lien ICS sortant FRI2PLAN du cercle Ixari afin d’éviter les doublons et les doubles rappels Google, sans toucher aux abonnements entrants.
- [x] Déclencher au changement de cercle une séquence globale logo FRI2PLAN puis verre à chaussettes, placée au-dessus de toute la coque afin de masquer tout contenu intermédiaire.
- [x] Corriger le libellé français du badge Récompenses afin d’afficher « récompenses disponibles » au pluriel.
- [x] Préparation TestFlight iOS 1.1.5 abandonnée : le train App Store Connect est fermé aux nouvelles builds.
- [x] Stratégie temporaire iOS 1.1.6 / Android 1.1.5 abandonnée pour préserver l’uniformité entre plateformes.
- [x] Vérifier la compatibilité native des binaires iOS publics 1.1.5 avant toute OTA du lot actuel.
- [x] Préparation Android 1.1.6 code 71 remplacée : cette build ne contient pas le contrôleur clavier natif.
- [x] Configuration locale 1.1.6 code 71 remplacée par une nouvelle build requise avec le module clavier natif.
- [ ] Incrémenter Android à versionCode 72 et reconstruire Android/iOS 1.1.6 avec le contrôleur clavier natif avant les soumissions stores.
- [x] Corriger l’écran Messages Android afin que la barre de saisie remonte et reste visible au-dessus du clavier.
- [x] Renforcer la correction Android en déplaçant explicitement la saisie Messages selon la hauteur réelle du clavier dans le pager.
- [x] Adapter la position de la saisie Messages Android à la position réelle des claviers flottants, pas seulement à leur hauteur.
- [x] Aligner la saisie Messages Android sur les insets réels du clavier afin de reproduire le positionnement natif au-dessus du clavier flottant.
- [x] Corriger l’ordre des Hooks de DiscussionGroupsTab lorsque l’utilisateur ouvre ou ferme une conversation de groupe.
- [x] Supprimer le délai de remontée de la saisie Messages lors de la première ouverture du clavier Android après navigation.
- [x] Analyser puis corriger les anomalies de l’écran Messages relevées dans la vidéo de validation Android.
- [x] Rendre fonctionnelle la flèche retour d’une conversation de groupe vers la liste des groupes.
- [x] Désactiver le balayage horizontal du pager pendant une conversation de groupe ou lorsque le clavier est ouvert, afin d’éviter les changements de page accidentels.
- [x] Remplacer les compensations manuelles de clavier par une structure native où la saisie Messages monte et descend comme un bloc avec le clavier Android.
- [x] Repositionner le conteneur complet des saisies Général et Groupes pour que les deux zones restent entièrement visibles au-dessus du clavier Android.
- [x] Ajouter un espacement Android commun au-dessus de la barre d’outils clavier afin d’afficher entièrement les saisies Général et Groupes.
- [x] Reconfigurer le redimensionnement racine Android et retirer les contournements de clavier des conversations Messages.
- [x] Refondre Général et Groupes autour d’un conteneur de conversation commun dont la saisie est redimensionnée nativement par Android.
- [x] Restaurer la coque du pager sans redimensionnement global, puis isoler le redimensionnement Android à la seule page Messages.
- [x] Organiser Général et Groupes en colonne conversationnelle standard : liste flexible et saisie fixe dans la zone Messages redimensionnée.
- [x] Intégrer un contrôleur natif de clavier standard pour synchroniser fiablement les conversations Général et Groupes avec le clavier système.
- [ ] Mettre de côté les fichiers locaux app.json et dépendances, puis récupérer la configuration 1.1.6 code 72 avec le contrôleur clavier natif.
- [ ] Vérifier le compte de service Google Play local et l’exclure du dépôt tout en le conservant pour `eas submit`.
- [ ] Installer puis valider sur Android la build 1.1.6 code 72 avec le contrôleur clavier natif dans Général et Groupes.
- [x] Afficher les messages du plus ancien au plus récent, avec le dernier message près de la saisie, dans Général et Groupes sur iOS et Android.
- [x] Ouvrir les pièces jointes de Messages dans un aperçu fermable identique sur iOS et Android.
- [ ] Publier l’OTA 1.1.6 uniquement après que les builds Android et iOS 1.1.6 soient disponibles en production sur leurs stores respectifs.
- [x] Préparer des builds de production 1.1.6 iOS et Android incluant les correctifs Messages, sans OTA complémentaire.
- [x] Enregistrer dans Git la configuration finale 1.1.6 avec Android versionCode 73 avant les builds de production.
- [x] Ajouter un accès clair au choix de langue dans le header mobile, en cohérence avec le réglage existant dans Paramètres.
- [x] Faire naviguer chaque notification vers l’écran et, si possible, l’élément concerné lors de son ouverture.
- [x] Corriger le raccourci Paramètres de la session afin qu’il ouvre Paramètres et non le Centre d’aide.
- [x] Harmoniser les promesses et les limites réellement appliquées du plan gratuit entre le site et l’application mobile.
- [x] Aligner l’application mobile sur la grille officielle du plan gratuit publiée sur le site, après validation des écarts constatés.
- [x] Conserver les membres existants à la fin de l’essai, tout en bloquant les nouvelles invitations dès deux membres actifs dans le plan gratuit.
- [ ] Vérifier et clarifier la continuité des comptes utilisateurs lors de l’arrêt de la version WebView annoncé pour le 31 août.
- [ ] Diagnostiquer et empêcher la création de rappels en double pour un même événement et un même utilisateur.
- [x] Corriger les clés de traduction visibles dans la confirmation d’ajout des ingrédients et le titre automatique de liste de courses depuis Repas.
- [x] Supprimer l’import React dupliqué qui bloque le bundling de RichHeader.
- [ ] Vérifier en conditions réelles que chaque limitation du plan gratuit est appliquée côté serveur et dans l’application.
- [x] Afficher le drapeau de la langue active dans le header mobile pour ouvrir le sélecteur de langue.
- [x] Ajouter une traduction espagnole complète basée sur le fichier français et l’intégrer à la détection ainsi qu’au sélecteur de langue.
- [x] Ajouter une traduction italienne complète basée sur le fichier français et l’intégrer à la détection ainsi qu’aux sélecteurs de langue.
- [x] Auditer les e-mails et notifications générés côté serveur afin de planifier leur prise en charge multilingue.
- [x] Localiser les jours, mois et formats de date dans les calendriers ainsi que les repas selon la langue active.
- [x] Localiser tous les libellés statiques du calendrier intime dans les cinq langues.
- [x] Définir un affichage multilingue sûr pour les récompenses et autres contenus créés avant le changement de langue.
- [x] Synchroniser immédiatement la langue affichée dans Paramètres après un changement effectué depuis le header.
- [x] Synchroniser la préférence de langue de l’application avec le profil serveur de chaque utilisateur.
- [ ] Traduire exhaustivement les e-mails, notifications push, rappels, messages système et erreurs serveur en FR, EN, DE, ES et IT.
- [x] Auditer les cercles orphelins après suppression d’utilisateur et corriger le nettoyage des futurs comptes supprimés.
- [x] Supprimer uniquement les cercles orphelins explicitement confirmés après inventaire de leurs membres et données.
- [x] Préserver les cercles avec membres existants en retirant seulement les adhésions des comptes supprimés et en réattribuant un administrateur si nécessaire.
- [x] Corriger les modales calendrier encore affichées en français après le choix de l’espagnol.
- [x] Assurer que la langue choisie dans l’application est appliquée à l’écran de connexion, sans revenir à la seule langue du téléphone.
- [ ] Corriger les rappels futurs afin qu’ils utilisent la langue de profil synchronisée, sans conserver une traduction française obsolète.
- [x] Vérifier les formulations et signes de ponctuation espagnols dans les écrans de connexion et le Centre d’aide.
- [ ] Reproduire les parcours signalés après installation de l’OTA avant de conclure à une régression non couverte par la mise à jour.
- [x] Ouvrir automatiquement l’inscription préremplie depuis un lien d’invitation pour un utilisateur non connecté.
- [x] Accepter le cercle d’origine après vérification e-mail et connexion, sans afficher la création de cercle.
- [x] Corriger les liens universels d’invitation afin de privilégier l’application Android/iOS installée avant la version web.
- [x] Faire ouvrir les liens d’invitation HTTPS dans l’application Android installée au lieu du WebView.
- [x] Sortir le WebView utilisateur du parcours d’invitation et d’accès aux fonctionnalités gratuites.
- [ ] Concevoir un accès d’administration séparé, réservé au superadmin, sans réintroduire le WebView dans le parcours utilisateur.
- [ ] Permettre de partager et rouvrir un lien d’invitation WhatsApp tant qu’il est en attente et non expiré.
- [x] Gérer explicitement les anciennes invitations lors de la réutilisation d’une adresse de test après suppression de son compte.
- [x] Vérifier et corriger la reconnaissance Android de l’application installée pour les liens d’invitation.
- [x] Configurer les Android App Links HTTPS et la vérification de domaine pour ouvrir directement FRI2PLAN depuis une invitation.
- [x] Créer et installer une build preview Android pour tester l’ouverture native des liens HTTPS d’invitation.
- [x] Ramener la vérification e-mail d’une invitation vers l’application native et le cercle d’origine au lieu de `/login` web.
- [x] Refondre l’invitation autour d’un lien e-mail, d’un partage WhatsApp et d’un code manuel pour les comptes existants.
- [x] Afficher l’inscription uniquement pour une adresse non existante et proposer la connexion ou le code pour un compte existant.
- [x] Ajouter une page de confirmation e-mail avec ouverture explicite de FRI2PLAN ou renvoi vers le store lorsque l’application est absente.
- [x] Gérer explicitement une invitation ouverte avec une session d’un autre compte déjà active.
- [x] Isoler le profil preview sur un canal OTA `preview` distinct de la production.
- [ ] Construire une APK preview Android dédiée à la validation des invitations.
- [ ] Valider le parcours complet par e-mail, WhatsApp/SMS et code manuel avant toute OTA production.
- [x] Corriger la reprise après vérification e-mail ou WhatsApp lorsqu’elle ouvre encore l’inscription au lieu de la connexion préremplie.
- [x] Afficher et rendre copiable le code alphanumérique du cercle depuis sa fiche détaillée.
- [x] Afficher la saisie d’adresse d’invitation entièrement au-dessus du clavier Android.
- [x] Partager par WhatsApp uniquement le lien d’invitation nominative, sans code dans le message.
- [x] Afficher, copier et partager séparément le code générique du cercle depuis sa fiche détaillée.
- [x] Garantir que « Rejoindre un cercle » consomme uniquement le code générique de cercle, jamais le code nominatif d’invitation.
- [x] Retirer toute copie ou affichage manuel du code nominatif d’invitation afin que seul le code générique de cercle soit copiable.
- [x] Garantir que le bouton « Continuer dans FRI2PLAN » ouvre toujours la connexion, même sans préremplissage d’adresse.
- [x] Supprimer l’écran noir et copier exactement le code générique visible dans la fiche de cercle.
- [ ] Intégrer une copie native fiable du code de cercle et fournir la preview Android correspondante.
- [ ] Construire et tester une nouvelle preview Android incluant le module de presse-papiers Expo pour valider la copie en un clic.
- [x] Conserver la page de confirmation e-mail jusqu’au clic explicite sur « Continuer dans FRI2PLAN », sans redirection automatique vers le site.
- [x] Remonter la saisie du code de cercle au-dessus du clavier Android dans la modale « Rejoindre un cercle ».
- [x] Corriger la structure JSX de la modale de code afin de rétablir le bundle OTA Android.
- [x] Auditer la membership attendue du compte PP dans le cercle Ixari, sans modifier les données avant confirmation.
- [x] Corriger l’affichage mobile si un cercle actif renvoyé par le serveur n’est pas chargé après connexion.
- [x] Réparer la régression de démarrage introduite par l’OTA de récupération du cercle actif, sans effacer le stockage utilisateur.
- [x] Reconstruire le prototype dev des tâches communes après la réinitialisation de l’environnement, sans publication production.
- [x] Valider la création, la progression individuelle, les points, la récurrence et le bundle Android des tâches communes avant OTA preview.
- [x] Remonter les modales Android « Créer un cercle » et « Rejoindre avec un code » au-dessus du clavier sans régression de fermeture.
- [x] Supprimer le doublon visuel d’une tâche commune après la validation d’un participant.
- [x] Conserver une tâche commune visible et administrable par son créateur ou administrateur, même s’il n’est pas participant.
- [x] Afficher un avertissement lorsqu’un administrateur non participant tente de valider une tâche commune.
- [x] Permettre à l’administrateur de modifier la liste des participants d’une tâche commune tant qu’elle n’est pas clôturée.
- [x] Renommer « Tâche personnelle » en « Tâche individuelle » dans les cinq langues de l’application.
- [x] Pousser le correctif serveur et le correctif mobile preview des tâches communes avant le test Android.
- [x] Diagnostiquer et corriger l’échec de déploiement Railway causé par les endpoints de tâches communes avant toute OTA preview.
- [x] Déployer les endpoints serveur dormants des tâches communes sans publier l’interface en production, afin d’autoriser le test EAS preview.
- [x] Appliquer la confirmation e-mail avec bouton « Continuer dans FRI2PLAN » au parcours d’adhésion par code de cercle, sans redirection automatique vers le web.
- [x] Simplifier le texte de succès de l’invitation en retirant la mention du code de cercle et en centrant le texte restant.
- [x] Préparer la version native 1.1.7, cohérente pour Android production et iOS TestFlight.
- [ ] Valider une build Android 1.1.7 avant soumission Google Play et une build iOS 1.1.7 dans TestFlight avant soumission Apple.
- [x] Passer uniquement `expo.version` à 1.1.7 en conservant `android.versionCode` à 76 et l’incrément iOS automatique.
- [x] Clarifier dans les cinq langues le titre et le texte d’aide affichés lors de la modification du nombre de participants d’une tâche commune.
- [x] Renvoyer un code d’erreur serveur stable lorsqu’un participant ayant terminé est retiré, puis l’afficher localisé dans les cinq langues de l’application.
- [x] Transmettre la langue active lors de l’inscription afin que l’e-mail de confirmation et sa page web soient envoyés dans la langue de l’utilisateur.
- [x] Localiser dans les cinq langues le message de confirmation après la copie d’un code de cercle.
- [x] Corriger la modale Android « Rejoindre avec un code » afin que le champ reste visible au-dessus du clavier lorsqu’il reçoit le focus.
- [x] Garantir dans tous les modules qu’une même action ne peut envoyer qu’une notification push par destinataire, même lorsqu’un utilisateur appartient à plusieurs cercles.
- [x] Ajouter une couverture de non-régression pour les doublons de push au niveau du service central de notification.
- [x] Remplacer tous les libellés et textes écrits en dur de l’écran d’inscription par des clés i18n dans les cinq langues.
- [x] Ajouter et vérifier les clés de règles de mot de passe manquantes afin qu’aucune clé technique `auth.pwd…` ne soit affichée.
- [x] Localiser tous les textes du parcours « Rejoindre une famille » dans les cinq langues de l’application.
- [x] Remplacer la feuille de saisie du code par une modale Android qui reste entièrement visible au-dessus du clavier.
- [x] Localiser dans les cinq langues les messages Android de l’authentification biométrique affichés depuis la connexion.
- [ ] Remplacer la feuille « Rejoindre une famille » par un dialogue Android fiable, distinct de la page et toujours visible avec le clavier.
- [x] Conserver les sélecteurs Android de date et d’heure dans la langue du téléphone ; un utilisateur anglais avec un téléphone anglais verra donc le dialogue Android en anglais.
- [x] Fusionner les correctifs validés de `feature/shared-tasks-dev` vers `main` pour la diffusion production 1.1.7.
- [ ] Publier l’OTA production iOS et Android uniquement après contrôle du commit fusionné sur `main`.

## Liens de recettes partagés — incident production
- [x] Diagnostiquer, sans modifier de données, pourquoi un membre non créateur voit une recette planifiée mais ne peut pas ouvrir son lien externe.
- [x] Garantir que chaque membre actif du même cercle peut ouvrir le lien public associé à une recette partagée, sans dépendre de l’identité de son créateur.
- [x] Ajouter une couverture de non-régression pour l’ouverture d’un lien de recette depuis le compte d’un membre non créateur.
- [ ] Valider le correctif sur Android avec un membre non créateur avant toute OTA de production.
