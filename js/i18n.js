// Traduction de l'interface. Le français est la langue du code ; l'anglais est obtenu par ce dictionnaire.
// Les textes affichés sont traduits au moment où ils entrent dans la page (observateur), ce qui couvre
// aussi les messages, les boîtes de dialogue et les info-bulles créés à la volée.
let stored = null; try { stored = localStorage.getItem('folio.lang'); } catch {}
export const lang = stored === 'fr' || stored === 'en' ? stored : (navigator.language || 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en';
export const locale = () => (lang === 'fr' ? 'fr-FR' : 'en-GB');
export function setLang(l) { try { localStorage.setItem('folio.lang', l); } catch {} location.reload(); }

const s = (n) => (+n > 1 ? 's' : '');
const EXACT = new Map(Object.entries({
  // barre supérieure
  'Ouvrir': 'Open', 'Enregistrer': 'Save', 'Imprimer': 'Print', 'Annuler': 'Undo', 'Rétablir': 'Redo', 'exemple': 'sample',
  'Nom du fichier': 'File name', 'Page précédente': 'Previous page', 'Page suivante': 'Next page', 'Numéro de page': 'Page number',
  'Zoom arrière': 'Zoom out', 'Zoom avant': 'Zoom in', 'Largeur': 'Fit width', 'Page entière': 'Whole page',
  'Rechercher dans le document': 'Search in document', 'Rechercher': 'Search', 'Résultat précédent': 'Previous result', 'Résultat suivant': 'Next result',
  'Organiser': 'Organise', 'Palette de commandes': 'Command palette', "Plus d'actions": 'More actions', 'Assistant': 'Assistant',
  'Résumer le document ou poser une question (I)': 'Summarise the document or ask a question (I)', 'Installer': 'Install',
  // outils
  'Outils': 'Tools', 'Sélection': 'Select', 'Sélection (V)': 'Select (V)', 'Modifier': 'Edit', 'Modifier le texte existant (E)': 'Edit existing text (E)',
  'Surligner': 'Highlight', 'Surligner du texte (H)': 'Highlight text (H)', 'Zone': 'Area', 'Surligner une zone (document scanné)': 'Highlight an area (scanned document)',
  'Texte': 'Text', 'Ajouter du texte (T)': 'Add text (T)', 'Note': 'Note', 'Note (N)': 'Note (N)', 'Dessin': 'Draw', 'Dessin libre (D)': 'Freehand drawing (D)',
  'Rectangle': 'Rectangle', 'Rectangle (R)': 'Rectangle (R)', 'Ellipse': 'Ellipse', 'Ellipse (O)': 'Ellipse (O)', 'Ligne': 'Line', 'Ligne (L)': 'Line (L)', 'Flèche': 'Arrow', 'Flèche (A)': 'Arrow (A)',
  'Signer': 'Sign', 'Tampon': 'Stamp', 'Image': 'Image', 'Insérer une image': 'Insert an image', 'Correcteur': 'Whiteout', 'Masquer une zone en blanc': 'Cover an area in white',
  'Caviarder': 'Redact', "Supprimer définitivement le contenu d'une zone": 'Permanently remove the content of an area',
  'Reconnaître le texte des pages scannées (OCR)': 'Recognise text in scanned pages (OCR)',
  'Couleur': 'Colour', 'Surligneur': 'Highlighter', 'Trait': 'Stroke', 'Taille': 'Size', 'Opacité': 'Opacity', 'Fond': 'Fill', 'Autre couleur': 'Other colour',
  "Supprimer l'annotation": 'Delete annotation', "Supprimer l'annotation (Suppr)": 'Delete annotation (Del)',
  'Cliquez sur une annotation pour la modifier, ou choisissez un outil ci-dessus.': 'Click an annotation to edit it, or pick a tool above.',
  'Cliquez sur la page pour y épingler une note.': 'Click the page to pin a note.',
  'Tracez un rectangle : la zone est recouverte de blanc (le contenu reste dans le fichier).': 'Draw a rectangle: the area is covered in white (the content stays in the file).',
  "Tracez un rectangle : le contenu sera définitivement supprimé à l'enregistrement.": 'Draw a rectangle: the content will be permanently removed on save.',
  "Cliquez sur la page pour placer l'élément.": 'Click the page to place the item.', 'Sélectionnez du texte pour le surligner.': 'Select text to highlight it.',
  'Tracez un rectangle pour surligner une zone.': 'Draw a rectangle to highlight an area.',
  'Cliquez sur une ligne de texte pour la réécrire. Entrée pour valider, Échap pour annuler la saisie en cours.': 'Click a line of text to rewrite it. Enter to confirm, Esc to discard what you typed.',
  // panneau latéral
  'Pages': 'Pages', 'Signets': 'Bookmarks', 'Annotations': 'Annotations', 'Pivoter à gauche': 'Rotate left', 'Pivoter à droite': 'Rotate right',
  'Dupliquer': 'Duplicate', 'Dupliquer les pages': 'Duplicate pages', 'Extraire dans un nouveau PDF': 'Extract to a new PDF', 'Extraire les pages': 'Extract pages',
  'Supprimer': 'Delete', 'Supprimer les pages': 'Delete pages', 'Insérer une page vierge': 'Insert a blank page', 'Ajouter des PDF ou des images': 'Add PDFs or images',
  'Ajouter': 'Add', 'Terminer': 'Done',
  'Glissez les pages pour les réordonner. Ctrl ou Maj + clic pour en sélectionner plusieurs. Déposez des fichiers PDF ou des images pour les fusionner ici.': 'Drag pages to reorder them. Ctrl or Shift + click to select several. Drop PDF files or images to merge them here.',
  'Ce document ne contient pas de signets.': 'This document has no bookmarks.',
  "Aucune annotation pour l'instant. Choisissez un outil dans la barre du haut : surligneur, texte, note, dessin…": 'No annotations yet. Pick a tool in the top bar: highlighter, text, note, drawing…',
  'Déposez vos fichiers PDF ou images': 'Drop your PDF files or images',
  'Texte modifié': 'Edited text', 'Surlignage': 'Highlight', 'Caviardage': 'Redaction',
  'Votre commentaire…': 'Your comment…',
  // messages généraux
  'Enregistrement annulé.': 'Save cancelled.', 'Ouverture': 'Opening', 'Préparation': 'Preparing', 'Préparation du PDF': 'Preparing the PDF', "Préparation de l'impression": 'Preparing to print',
  'Ajout des fichiers': 'Adding files', 'Extraction des pages': 'Extracting pages', 'Extraction du texte': 'Extracting text', "Création de l'image": 'Creating the image',
  'Division du document': 'Splitting the document', 'Reconnaissance du texte': 'Recognising text', 'Comparaison des documents': 'Comparing documents', 'Comparaison visuelle': 'Visual comparison',
  'Création du certificat': 'Creating the certificate',
  'Page supprimée (Ctrl+Z pour annuler)': 'Page deleted (Ctrl+Z to undo)', 'Un document doit garder au moins une page.': 'A document must keep at least one page.',
  "L'impression n'est pas disponible dans cette vue : enregistrez le PDF puis imprimez-le.": 'Printing is not available in this view: save the PDF, then print it.',
  "Cliquez sur la page à l'endroit voulu.": 'Click the page where you want it.', 'Image illisible.': 'Unreadable image.',
  'Ce document semble scanné : cliquez sur « OCR » pour rendre son texte sélectionnable et cherchable.': 'This document looks scanned: click "OCR" to make its text selectable and searchable.',
  "Cette page ne contient pas de texte modifiable. Si elle est scannée, lancez d'abord « OCR ».": 'This page has no editable text. If it is a scan, run "OCR" first.',
  'Cliquez directement sur une ligne de texte.': 'Click directly on a line of text.',
  'Les zones caviardées ont été supprimées du fichier (pages concernées converties en image).': 'Redacted areas were removed from the file (affected pages converted to images).',
  'PDF protégé par mot de passe.': 'PDF protected with a password.',
  // dialogues génériques
  'Valider': 'OK', 'Compris': 'Got it', 'Fermer': 'Close', 'Appliquer': 'Apply', 'Exporter': 'Export',
  'Document protégé': 'Protected document', 'Mot de passe': 'Password', 'Mot de passe incorrect. Réessayez.': 'Wrong password. Try again.',
  'Ouvrir un autre document ?': 'Open another document?', 'Le document en cours contient des modifications non enregistrées.': 'The current document has unsaved changes.',
  'Ouvrir à la place': 'Open instead', 'Ajouter à la fin': 'Append',
  // signature manuscrite, tampons
  'Signer le document': 'Sign the document', 'Placer la signature': 'Place signature', 'Dessiner': 'Draw', 'Saisir': 'Type', 'Importer': 'Import', 'Encre': 'Ink', 'Effacer': 'Clear',
  'Bleu nuit': 'Midnight blue', 'Noir': 'Black', 'Bleu': 'Blue', 'Rouge': 'Red', 'Vert': 'Green', 'Gris': 'Grey',
  'Signature saisie au clavier': 'Typed signature', 'Votre nom': 'Your name', 'Image de votre signature (PNG à fond transparent de préférence)': 'Image of your signature (preferably a PNG with a transparent background)',
  'Signatures enregistrées sur cet appareil': 'Signatures saved on this device', 'Utiliser cette signature': 'Use this signature', 'Signature enregistrée': 'Saved signature',
  'Conserver cette signature sur cet appareil': 'Keep this signature on this device', "Tracez, saisissez ou importez d'abord une signature.": 'Draw, type or import a signature first.',
  'Apposer un tampon': 'Add a stamp', 'Créer ce tampon': 'Create this stamp', 'Tampon personnalisé': 'Custom stamp', 'Texte libre, par exemple « À RÉVISER »': 'Free text, for example "TO REVISE"',
  'Choisissez un modèle ou saisissez un texte.': 'Pick a preset or type a text.',
  'APPROUVÉ': 'APPROVED', 'REFUSÉ': 'REJECTED', 'BROUILLON': 'DRAFT', 'CONFIDENTIEL': 'CONFIDENTIAL', 'PAYÉ': 'PAID', 'COPIE': 'COPY', 'URGENT': 'URGENT', 'REÇU': 'RECEIVED', 'VALIDÉ': 'VALIDATED',
  // filigrane, numérotation, propriétés
  'Ajouter un filigrane': 'Add a watermark', 'Angle (°)': 'Angle (°)', 'Appliquer à': 'Apply to', 'Toutes les pages': 'All pages', 'Pages sélectionnées (ou page courante)': 'Selected pages (or current page)',
  'Le filigrane reste modifiable : sélectionnez-le sur une page pour le déplacer ou le supprimer.': 'The watermark stays editable: select it on a page to move or delete it.', 'Filigrane ajouté': 'Watermark added',
  'Numéroter les pages': 'Number the pages', 'Numéroter': 'Number', 'Format': 'Format', 'Position': 'Position', 'En bas, au centre': 'Bottom centre', 'En bas, à droite': 'Bottom right', 'En haut, à droite': 'Top right',
  'Premier numéro': 'First number', 'Pages numérotées': 'Pages numbered', 'Page 1 sur 12': 'Page 1 of 12',
  'Propriétés du document': 'Document properties', 'Titre': 'Title', 'Auteur': 'Author', 'Sujet': 'Subject', 'Mots-clés (séparés par des virgules)': 'Keywords (comma-separated)', 'Propriétés mises à jour': 'Properties updated',
  // export
  'Exporter le document': 'Export the document', 'PDF standard : texte sélectionnable, formulaires conservés': 'Standard PDF: selectable text, forms kept',
  "PDF aplati en images : rien n'est modifiable ni copiable": 'PDF flattened to images: nothing can be edited or copied',
  'Word (.docx) : titres, paragraphes, listes et tableaux': 'Word (.docx): headings, paragraphs, lists and tables', 'Excel (.xlsx) : une feuille par page, tableaux en colonnes': 'Excel (.xlsx): one sheet per page, tables in columns',
  'Markdown (.md) : texte structuré': 'Markdown (.md): structured text', 'Texte brut (.txt)': 'Plain text (.txt)',
  '100 ppp, fichier léger': '100 dpi, small file', '150 ppp, équilibré': '150 dpi, balanced', '220 ppp, impression': '220 dpi, print', 'Résolution des pages aplaties': 'Resolution of flattened pages',
  "Mot de passe d'ouverture": 'Password to open', 'Confirmer': 'Confirm', 'Laisser vide pour ne pas protéger': 'Leave empty for no protection',
  "Le fichier est chiffré (AES 256 bits) : sans le mot de passe, il ne peut pas être ouvert, et il n'existe aucun moyen de le récupérer en cas d'oubli.": 'The file is encrypted (AES 256-bit): without the password it cannot be opened, and there is no way to recover it if forgotten.',
  "La conversion reprend le texte du PDF et reconstruit sa structure d'après la position des lignes. Les images, les polices et la mise en page exacte ne sont pas reprises ; les pages scannées et les mises en page sur plusieurs colonnes donnent un résultat approximatif.": 'The conversion takes the text of the PDF and rebuilds its structure from the position of the lines. Images, fonts and the exact layout are not carried over; scanned pages and multi-column layouts give an approximate result.',
  'Les deux mots de passe ne sont pas identiques.': 'The two passwords do not match.',
  "Ce document ne contient pas de texte à convertir. S'il est scanné, lancez d'abord « OCR » dans la barre d'outils.": 'This document has no text to convert. If it is a scan, run "OCR" from the toolbar first.',
  'Diviser le document': 'Split the document', 'Diviser': 'Split', 'Plages de pages': 'Page ranges', 'ou un fichier toutes les N pages': 'or one file every N pages', 'par exemple : 1': 'for example: 1',
  'Chaque partie devient un fichier PDF distinct.': 'Each part becomes a separate PDF file.',
  // OCR
  'Reconnaissance de texte (OCR)': 'Text recognition (OCR)', 'Reconnaître le texte (OCR)': 'Recognise text (OCR)', 'Lancer la reconnaissance': 'Start recognition', 'Toutes les pages sans texte': 'All pages without text',
  'Langues présentes dans le document': 'Languages in the document', 'Arrêter': 'Stop', 'Cochez au moins une langue.': 'Tick at least one language.',
  "Le moteur de reconnaissance ne peut pas être chargé dans cette vue. Il est disponible dans la version web et dans l'application installée :": 'The recognition engine cannot be loaded in this view. It is available in the web version and in the installed app:',
  'Le texte des pages scannées devient sélectionnable, cherchable, surlignable et exportable. Tout se passe sur votre appareil ; comptez quelques secondes par page.': 'Text in scanned pages becomes selectable, searchable, highlightable and exportable. Everything happens on your device; allow a few seconds per page.',
  "Ne cochez que les langues réellement présentes : chaque langue ajoutée ralentit la reconnaissance. Pour l'arabe, le chinois et le japonais, le texte reconnu est utilisable à l'écran et dans les exports Word, Excel et Markdown, mais n'est pas inscrit dans le PDF enregistré.": 'Only tick the languages actually present: each extra language slows recognition down. For Arabic, Chinese and Japanese, the recognised text can be used on screen and in Word, Excel and Markdown exports, but is not written into the saved PDF.',
  'Toutes les pages contiennent déjà du texte : rien à reconnaître.': 'Every page already has text: nothing to recognise.', 'Ces pages contiennent déjà du texte : rien à reconnaître.': 'These pages already have text: nothing to recognise.',
  'Arrêté avant la fin.': 'Stopped before the end.',
  'Français': 'French', 'Anglais': 'English', 'Espagnol': 'Spanish', 'Allemand': 'German', 'Italien': 'Italian', 'Portugais': 'Portuguese', 'Néerlandais': 'Dutch', 'Polonais': 'Polish', 'Russe': 'Russian', 'Arabe': 'Arabic', 'Chinois simplifié': 'Simplified Chinese', 'Japonais': 'Japanese',
  // lecture, divers
  "La lecture à voix haute n'est pas disponible dans ce navigateur.": 'Read aloud is not available in this browser.', 'Lecture arrêtée': 'Reading stopped',
  'Cette page ne contient pas de texte lisible (document scanné ?).': 'This page has no readable text (scanned document?).', 'Lecture de la page en cours. Relancez la commande pour arrêter.': 'Reading the page aloud. Run the command again to stop.',
  'Plein écran indisponible ici.': 'Full screen is not available here.', 'Raccourcis clavier': 'Keyboard shortcuts', 'Que voulez-vous faire ?': 'What do you want to do?', 'Aucune commande ne correspond.': 'No matching command.', 'Suppr': 'Del',
  // commandes
  'Ouvrir un fichier…': 'Open a file…', 'Enregistrer le PDF': 'Save the PDF', 'Exporter… (PDF protégé, Word, Excel, Markdown)': 'Export… (protected PDF, Word, Excel, Markdown)',
  'Enregistrer avec un mot de passe…': 'Save with a password…', 'Exporter en Word (.docx)': 'Export to Word (.docx)', 'Exporter en Excel (.xlsx)': 'Export to Excel (.xlsx)', 'Exporter en Markdown (.md)': 'Export to Markdown (.md)',
  'Ajuster à la largeur': 'Fit to width', 'Afficher la page entière': 'Show the whole page',
  'Outil : sélection': 'Tool: select', 'Outil : surligner le texte': 'Tool: highlight text', 'Outil : modifier le texte existant': 'Tool: edit existing text', 'Outil : surligner une zone': 'Tool: highlight an area',
  'Outil : texte': 'Tool: text', 'Outil : note': 'Tool: note', 'Outil : dessin libre': 'Tool: freehand drawing', 'Outil : rectangle': 'Tool: rectangle', 'Outil : ellipse': 'Tool: ellipse', 'Outil : ligne': 'Tool: line',
  'Outil : flèche': 'Tool: arrow', 'Outil : correcteur blanc': 'Tool: whiteout', 'Outil : caviarder': 'Tool: redact',
  'Reconnaître le texte des pages scannées (OCR)…': 'Recognise text in scanned pages (OCR)…', 'Signer… (signature manuscrite)': 'Sign… (handwritten signature)',
  'Signer avec un certificat (signature numérique)…': 'Sign with a certificate (digital signature)…', 'Apposer un tampon…': 'Add a stamp…', 'Insérer une image…': 'Insert an image…',
  "Supprimer l'annotation sélectionnée": 'Delete the selected annotation', "Dupliquer l'annotation sélectionnée": 'Duplicate the selected annotation', 'Organiser les pages': 'Organise pages',
  'Pivoter les pages à gauche': 'Rotate pages left', 'Pivoter les pages à droite': 'Rotate pages right',
  'Pivoter la page de 90° vers la gauche': 'Rotate the page 90° left', 'Pivoter la page de 90° vers la droite': 'Rotate the page 90° right',
  'Pivoter la page de 90° vers la gauche (Ctrl+Maj+←)': 'Rotate the page 90° left (Ctrl+Shift+←)', 'Pivoter la page de 90° vers la droite (Ctrl+Maj+→)': 'Rotate the page 90° right (Ctrl+Shift+→)',
  'Ctrl+Maj+←': 'Ctrl+Shift+←', 'Ctrl+Maj+→': 'Ctrl+Shift+→', 'Extraire les pages dans un nouveau PDF': 'Extract pages to a new PDF',
  'Ajouter des PDF ou des images (fusionner)…': 'Add PDFs or images (merge)…', 'Diviser le document…': 'Split the document…',
  'Assistant : résumer le document, poser une question': 'Assistant: summarise the document, ask a question', 'Comparer avec un autre PDF…': 'Compare with another PDF…',
  'Ajouter un filigrane…': 'Add a watermark…', 'Numéroter les pages…': 'Number the pages…', 'Propriétés du document…': 'Document properties…',
  'Exporter le texte (.txt)': 'Export the text (.txt)', 'Exporter la page courante en image (.png)': 'Export the current page as an image (.png)',
  'Lire la page à voix haute': 'Read the page aloud', 'Lecture de nuit (pages inversées)': 'Night reading (inverted pages)', 'Basculer thème clair / sombre': 'Toggle light / dark theme', 'Plein écran': 'Full screen',
  'Installer sur le bureau…': 'Install on this computer…',
  // installation
  'Installer sur le bureau': 'Install on this computer', "Ouvrir l'application": 'Open the app', 'Installation sur le bureau': 'Install on this computer', 'Installer Folio': 'Install Folio',
  'Installation impossible depuis cette vue.': 'Cannot install from this view.', "Vous êtes déjà dans l'application installée.": 'You are already in the installed app.',
  "Folio est déjà installé : vous êtes dans l'application.": 'Folio is already installed: you are in the app.', 'Folio est installé sur cet appareil.': 'Folio is installed on this device.',
  'iPhone, iPad': 'iPhone, iPad', 'Chrome, Edge': 'Chrome, Edge', 'Safari (Mac)': 'Safari (Mac)',
  "Dans Safari : bouton Partager, puis « Sur l'écran d'accueil ».": 'In Safari: Share button, then "Add to Home Screen".',
  "Icône d'installation à droite de la barre d'adresse, ou menu ⋮ puis « Installer Folio PDF ».": 'Install icon at the right of the address bar, or ⋮ menu then "Install Folio PDF".',
  'Menu Fichier, puis « Ajouter au Dock ».': 'File menu, then "Add to Dock".', "L'installation n'y est pas proposée : utilisez Chrome, Edge ou Safari.": 'Installation is not offered there: use Chrome, Edge or Safari.',
  'La vérification est encore en cours, réessayez dans quelques secondes.': 'Still checking, try again in a few seconds.',
  "Cette vue ne propose pas l'installation : ouvrez Folio dans l'application Claude pour ordinateur (Mac ou Windows), et vérifiez que les applications de bureau sont activées pour votre compte.": 'This view does not offer installation: open Folio in the Claude desktop app (Mac or Windows), and check that desktop apps are enabled for your account.',
  "L'application est déjà installée sur cet ordinateur : ouvrez-la depuis vos applications.": 'The app is already installed on this computer: open it from your applications.',
  "L'installation n'est pas disponible ici (navigateur, mobile ou fenêtre détachée). Ouvrez Folio dans la fenêtre principale de l'application Claude pour ordinateur.": 'Installation is not available here (browser, mobile or detached window). Open Folio in the main window of the Claude desktop app.',
  // signature numérique
  'Signer avec un certificat': 'Sign with a certificate', 'Signer et enregistrer': 'Sign and save', 'Certificat (.p12 ou .pfx)': 'Certificate (.p12 or .pfx)', 'Aucun certificat chargé.': 'No certificate loaded.',
  'Mot de passe du certificat': 'Certificate password', "Je n'ai pas de certificat : en créer un": 'I have no certificate: create one', 'Motif (facultatif)': 'Reason (optional)', 'Lieu (facultatif)': 'Location (optional)',
  'par exemple : Approbation du rapport': 'for example: Report approval', 'par exemple : Lyon': 'for example: London',
  'Afficher une mention de signature sur le document': 'Show a signature notice on the document', 'Emplacement de la mention': 'Position of the notice',
  'Dernière page, en bas à gauche': 'Last page, bottom left', 'Dernière page, en bas à droite': 'Last page, bottom right', 'Première page, en bas à gauche': 'First page, bottom left', 'Première page, en bas à droite': 'First page, bottom right',
  'Ajouter un horodatage certifié (RFC 3161)': 'Add a certified timestamp (RFC 3161)', "Service d'horodatage": 'Timestamp service', 'Adresse du relais': 'Relay address',
  "Un tiers atteste la date et l'heure de la signature ; seule une empreinte lui est envoyée, jamais le document. La demande passe par le relais de Folio : laissez l'adresse vide pour utiliser celui par défaut.": 'A third party certifies the date and time of the signature; only a fingerprint is sent to it, never the document. The request goes through the Folio relay: leave the address empty to use the default one.',
  'La signature numérique scelle le document : toute modification ultérieure est détectée par les lecteurs PDF. Votre certificat et sa clé restent sur cet appareil.': 'A digital signature seals the document: any later change is detected by PDF readers. Your certificate and its key stay on this device.',
  "Niveau juridique : la valeur de la signature dépend du certificat. Avec un certificat délivré par un prestataire reconnu, c'est une signature avancée. Une signature « qualifiée » au sens du règlement eIDAS exige un dispositif certifié (carte, clé ou service distant) que Folio ne peut pas piloter.": 'Legal level: the value of the signature depends on the certificate. With a certificate issued by a recognised provider, it is an advanced signature. A "qualified" signature under the eIDAS regulation requires a certified device (card, token or remote service) that Folio cannot drive.',
  'Chargez un certificat .p12 ou créez-en un.': 'Load a .p12 certificate or create one.', "L'adresse du relais doit commencer par https://": 'The relay address must start with https://',
  'Créer un certificat personnel': 'Create a personal certificate', 'Créer et télécharger': 'Create and download', 'Nom et prénom': 'Full name', 'Organisation (facultatif)': 'Organisation (optional)', 'Pays': 'Country',
  'Adresse e-mail (facultatif)': 'Email address (optional)',
  "Un certificat auto-signé prouve que le document n'a pas été modifié après signature, mais votre identité n'est attestée par aucun tiers : les lecteurs PDF afficheront « validité inconnue » tant que le destinataire ne vous a pas ajouté à ses identités de confiance.": 'A self-signed certificate proves the document was not changed after signing, but no third party vouches for your identity: PDF readers will show "validity unknown" until the recipient adds you to their trusted identities.',
  'Indiquez votre nom.': 'Enter your name.', "Choisissez un mot de passe d'au moins 4 caractères, saisi deux fois à l'identique.": 'Choose a password of at least 4 characters, typed identically twice.',
  'Conservez ce fichier .p12 et son mot de passe : ils vous serviront pour les prochaines signatures.': 'Keep this .p12 file and its password: you will need them for future signatures.',
  'Mot de passe du certificat incorrect.': 'Wrong certificate password.', 'Fichier de certificat illisible (attendu : .p12 ou .pfx).': 'Unreadable certificate file (expected: .p12 or .pfx).',
  'Ce certificat ne contient pas de clé privée RSA utilisable (les clés à courbe elliptique ne sont pas prises en charge).': 'This certificate has no usable RSA private key (elliptic-curve keys are not supported).',
  'Aucun certificat ne correspond à la clé privée du fichier.': 'No certificate matches the private key in the file.', 'Horodatage refusé par le service.': 'Timestamp refused by the service.', 'Horodatage impossible : réponse illisible.': 'Timestamp failed: unreadable response.',
  'Signé numériquement par': 'Digitally signed by',
  // comparaison
  'Comparaison': 'Comparison', 'Visuel': 'Visual', '↑ Précédente': '↑ Previous', 'Suivante ↓': 'Next ↓', 'Exporter le rapport': 'Export report', 'Document ouvert': 'Open document', 'Second document': 'Second document',
  'Absent du second': 'Missing from the second', 'Ajouté dans le second': 'Added in the second', 'Modifié': 'Changed', 'Différence visuelle': 'Visual difference',
  'Page absente du second document': 'Page missing from the second document', 'Page ajoutée dans le second document': 'Page added in the second document', 'Page largement différente': 'Page largely different',
  'Format ou orientation de page différent': 'Different page size or orientation',
  'Aucune différence de texte entre les deux documents.': 'No text difference between the two documents.', 'Pour vérifier aussi les images, les tracés et la mise en forme, passez en mode « Visuel ».': 'To also check images, drawings and formatting, switch to "Visual" mode.',
  "Aucune différence visuelle : les pages sont identiques à l'affichage.": 'No visual difference: the pages look identical.',
  'Les pages de même rang sont superposées. Une ligne ajoutée décale tout ce qui suit : ces décalages apparaissent aussi comme des différences.': 'Pages with the same number are overlaid. An added line shifts everything after it: those shifts also show up as differences.',
  'Aucun des deux documents ne contient de texte : utilisez la comparaison visuelle.': 'Neither document contains text: use the visual comparison.',
  "Le document ouvert ne contient pas de texte : lancez d'abord l'OCR, ou utilisez la comparaison visuelle.": 'The open document has no text: run OCR first, or use the visual comparison.',
  "Le second document ne contient pas de texte (document scanné) : utilisez la comparaison visuelle, ou passez-le d'abord à l'OCR.": 'The second document has no text (scanned document): use the visual comparison, or run OCR on it first.',
  '# Comparaison de documents': '# Document comparison', '## Différences de texte': '## Text differences', '## Différences visuelles': '## Visual differences', 'Aucune.': 'None.',
  // assistant
  "Fermer l'assistant": 'Close the assistant', "Moteur d'analyse": 'Analysis engine', 'Langue des réponses': 'Answer language', 'Langue : automatique': 'Language: automatic',
  'Analyse rapide, instantanée (sans IA)': 'Quick analysis, instant (no AI)', 'IA locale très légère : Qwen2.5 0.5B (≈ 400 Mo, qualité limitée)': 'Very light local AI: Qwen2.5 0.5B (≈ 400 MB, limited quality)',
  'IA locale : Qwen2.5 1.5B (≈ 1 Go)': 'Local AI: Qwen2.5 1.5B (≈ 1 GB)', 'IA locale plus précise : Phi-3.5 mini (≈ 2,3 Go)': 'More accurate local AI: Phi-3.5 mini (≈ 2.3 GB)',
  'Extraits du document choisis par calcul : instantané, fonctionne partout, sans reformulation.': 'Excerpts from the document picked by computation: instant, works everywhere, no rewording.',
  'Résumer le document': 'Summarise the document', 'Demander': 'Ask', 'Posez une question sur le document…': 'Ask a question about the document…', 'Question': 'Question',
  "Demandez un résumé du document ouvert, ou posez une question précise : l'assistant répond à partir du texte et indique les pages.": 'Ask for a summary of the open document, or ask a precise question: the assistant answers from the text and cites the pages.',
  'Modèle prêt.': 'Model ready.', 'Rédaction en cours…': 'Writing…',
  "C'est normal sur un ordinateur sans carte graphique dédiée. Pour aller plus vite : choisissez un modèle plus léger, ou l'analyse rapide, qui est instantanée.": 'This is normal on a computer without a dedicated graphics card. To go faster: pick a lighter model, or quick analysis, which is instant.', 'Demande arrêtée.': 'Request stopped.', 'Ce modèle sera chargé à la prochaine demande.': 'This model will be loaded on the next request.',
  "J'ai sélectionné à la place :": 'I selected instead:', 'Relancez votre demande.': 'Run your request again.',
  'Qwen2.5 0.5B (≈ 400 Mo, qualité limitée)': 'Qwen2.5 0.5B (≈ 400 MB, limited quality)', 'Qwen2.5 1.5B (≈ 1 Go)': 'Qwen2.5 1.5B (≈ 1 GB)', 'Phi-3.5 mini (≈ 2,3 Go)': 'Phi-3.5 mini (≈ 2.3 GB)',
  "**Impossible d'utiliser l'IA locale.**": '**Cannot use the local AI.**', "L'analyse rapide reste disponible dans le menu du haut de ce panneau.": 'Quick analysis is still available in the menu at the top of this panel.',
  "La carte graphique de cet appareil n'a pas tenu la charge (mémoire insuffisante ou pilote instable). Essayez un modèle plus léger, fermez d'autres onglets, ou utilisez l'analyse rapide.": 'The graphics card of this device could not cope (not enough memory or an unstable driver). Try a lighter model, close other tabs, or use quick analysis.',
  "Le modèle n'a pas pu être téléchargé : vérifiez votre connexion, puis réessayez.": 'The model could not be downloaded: check your connection, then try again.',
  "Ce navigateur ne prend pas en charge WebGPU, nécessaire à l'IA locale. Utilisez Chrome ou Edge récent sur ordinateur, ou restez sur l'analyse rapide.": 'This browser does not support WebGPU, which local AI needs. Use a recent Chrome or Edge on a computer, or stay with quick analysis.',
  "Aucune carte graphique utilisable n'a été trouvée pour l'IA locale. Restez sur l'analyse rapide.": 'No usable graphics card was found for local AI. Stay with quick analysis.',
  // document d'exemple
  'Bienvenue dans Folio': 'Welcome to Folio', 'Bienvenue dans Folio.pdf': 'Welcome to Folio.pdf',
  "DOCUMENT D'EXEMPLE  ·  1 / 3": 'SAMPLE DOCUMENT  ·  1 / 3', "DOCUMENT D'EXEMPLE  ·  2 / 3": 'SAMPLE DOCUMENT  ·  2 / 3', "DOCUMENT D'EXEMPLE  ·  3 / 3": 'SAMPLE DOCUMENT  ·  3 / 3',
  "Ce document sert de terrain d'essai. Rien de ce que vous ouvrez ici ne quitte votre": 'This document is a playground. Nothing you open here leaves your device:',
  "appareil : la lecture, l'annotation et l'export se font entièrement dans votre navigateur.": 'reading, annotating and exporting all happen entirely in your browser.',
  'À essayer tout de suite': 'Try it right now',
  'choisissez « Surligner » puis sélectionnez cette phrase à la souris.': 'pick "Highlight" then select this sentence with the mouse.',
  'Annoter': 'Annotate', 'ajoutez du texte, une note, une flèche ou un dessin libre où vous voulez.': 'add text, a note, an arrow or a freehand drawing anywhere.',
  'dessinez votre signature une fois, elle reste disponible pour la suite.': 'draw your signature once, it stays available afterwards.',
  'réordonnez, pivotez, dupliquez, supprimez ou extrayez des pages.': 'reorder, rotate, duplicate, delete or extract pages.',
  'Fusionner': 'Merge', "déposez d'autres PDF ou des images dans la colonne des pages.": 'drop other PDFs or images into the pages column.',
  'le contenu masqué est réellement supprimé du fichier enregistré.': 'the hidden content is truly removed from the saved file.',
  'Ctrl + F pour chercher, Ctrl + K pour toutes les commandes.': 'Ctrl + F to search, Ctrl + K for every command.',
  'Pour travailler sur vos propres fichiers, cliquez sur « Ouvrir » ou déposez un PDF': 'To work on your own files, click "Open" or drop a PDF',
  "n'importe où dans la fenêtre.": 'anywhere in the window.',
  "Formulaire d'essai": 'Sample form', 'Les champs ci-dessous sont de vrais champs PDF : cliquez dedans pour les remplir.': 'The fields below are real PDF fields: click inside to fill them in.',
  'Les valeurs saisies sont conservées dans le fichier enregistré.': 'The values you type are kept in the saved file.',
  'Société': 'Company', 'Date': 'Date', "J'ai lu et j'accepte les conditions décrites dans ce document.": 'I have read and accept the terms described in this document.', 'Signature': 'Signature',
  "Utilisez l'outil « Signer » puis cliquez au-dessus de la ligne.": 'Use the "Sign" tool, then click above the line.',
  'Données à caviarder': 'Data to redact',
  'Cette page contient des informations fictives. Tracez un rectangle « Caviarder » sur les': 'This page holds fictitious information. Draw a "Redact" rectangle over the',
  'lignes sensibles, enregistrez, puis rouvrez le fichier : le texte masqué a disparu,': 'sensitive lines, save, then reopen the file: the hidden text is gone,',
  'il ne peut plus être ni copié ni retrouvé par une recherche.': 'it can no longer be copied or found by a search.',
  'Titulaire du compte : Camille Martin': 'Account holder: Camille Martin', 'Téléphone : 06 12 34 56 78': 'Phone: 06 12 34 56 78', 'Adresse : 14 rue des Tanneurs, 69005 Lyon': 'Address: 14 rue des Tanneurs, 69005 Lyon',
  "À l'inverse, l'outil « Correcteur » pose un simple cache blanc : pratique pour masquer une": 'By contrast, the "Whiteout" tool only lays a white patch: handy to hide a',
  "mention avant d'écrire par-dessus, mais le contenu d'origine reste dans le fichier.": 'mention before writing over it, but the original content stays in the file.',
  'Texte ajouté': 'Added text',
  // extraction de données
  'Extraire les données': 'Extract data', 'Résumer': 'Summarise', 'Relever les parties, dates, montants, références…': 'Pick out parties, dates, amounts, references…',
  'Relevé automatique : vérifiez les valeurs importantes dans le texte.': 'Automatic extraction: check the important values in the text.',
  "Aucune donnée structurée (date, montant, référence, nom…) n'a été relevée dans ce document.": 'No structured data (date, amount, reference, name…) was found in this document.',
  'Exporter vers Excel': 'Export to Excel', 'Rédiger une fiche de synthèse': 'Write a fact sheet',
  "La fiche de synthèse est rédigée par une IA locale : choisissez-en une dans le menu du haut de ce panneau, puis cliquez de nouveau. Le relevé ci-dessus, lui, ne dépend d'aucune IA.": 'The fact sheet is written by a local AI: pick one in the menu at the top of this panel, then click again. The extraction above does not depend on any AI.',
  'Sociétés et organismes': 'Companies and organisations', 'Personnes': 'People', 'Dates': 'Dates', 'Montants': 'Amounts', 'Pourcentages': 'Percentages', 'Durées et délais': 'Durations and deadlines',
  'Références': 'References', 'Identifiants': 'Identifiers', 'Coordonnées': 'Contact details',
  'Données': 'Data', 'Catégorie': 'Category', 'Valeur': 'Value', 'Valeur normalisée': 'Normalised value', 'Unité': 'Unit', 'Contexte': 'Context',
  // mises à jour
  'Mettre à jour': 'Update', 'Plus tard': 'Later', "Recharger l'application": 'Reload the app', 'Mettre à jour Folio ?': 'Update Folio?', 'Mettre à jour maintenant': 'Update now',
  "La mise à jour recharge l'application : les modifications non enregistrées des documents ouverts seront perdues. Enregistrez d'abord si besoin.": 'Updating reloads the app: unsaved changes to the open document will be lost. Save first if needed.',
  'Impossible de vérifier : pas de connexion.': 'Cannot check: no connection.', 'Dans cette vue, la mise à jour se fait en rechargeant la page.': 'In this view, update by reloading the page.',
  // numérisation et nettoyage
  'Numériser': 'Scan', 'Nettoyer': 'Clean up', 'Numériser un document papier à partir de photos': 'Scan a paper document from photos',
  'Nettoyer les pages scannées : fond éclairci, redressement, bords': 'Clean up scanned pages: brighter background, straightening, edges',
  'Numériser un document papier (photos)…': 'Scan a paper document (photos)…', 'Nettoyer les pages scannées…': 'Clean up scanned pages…', 'Nettoyer les pages scannées': 'Clean up scanned pages',
  'Noir et blanc net': 'Crisp black and white', 'Niveaux de gris': 'Greyscale', 'Couleur éclaircie': 'Brightened colour', "Photo d'origine": 'Original photo',
  'Bords : inchangés': 'Edges: unchanged', 'Bords blanchis : 4 mm': 'Whitened edges: 4 mm', 'Bords blanchis : 8 mm': 'Whitened edges: 8 mm', 'Bords blanchis : 14 mm': 'Whitened edges: 14 mm',
  'Redresser': 'Straighten', 'Avant': 'Before', 'Après': 'After', 'Nettoyage des pages': 'Cleaning pages',
  "Aperçu sur la page affichée. Le fond est éclairci, les ombres et le jaunissement retirés, le texte renforcé. Les pages nettoyées deviennent des images : passez l'OCR ensuite pour retrouver un texte sélectionnable. L'opération s'annule avec Ctrl+Z.": 'Preview on the displayed page. The background is brightened, shadows and yellowing removed, text strengthened. Cleaned pages become images: run OCR afterwards to get selectable text back. Undo with Ctrl+Z.',
  'Aucune page scannée à nettoyer : toutes les pages contiennent déjà du texte.': 'No scanned page to clean: every page already has text.',
  'Lancez « OCR » pour rendre le texte sélectionnable.': 'Run "OCR" to make the text selectable.',
  "Les pages nettoyées sont devenues des images : leur ancien texte sélectionnable a été remplacé. Relancez l'OCR si besoin.": 'The cleaned pages became images: their former selectable text was replaced. Run OCR again if needed.',
  'Prendre une photo': 'Take a photo', 'Choisir des photos': 'Choose photos', 'Créer un nouveau document': 'Create a new document', 'Ajouter au document ouvert': 'Add to the open document',
  'Numériser un document papier': 'Scan a paper document',
  'Photographiez chaque page bien à plat, sur un fond plus sombre que la feuille, sans flash. Folio repère la feuille, redresse la perspective et éclaircit le fond.': 'Photograph each page lying flat, on a background darker than the sheet, without flash. Folio finds the sheet, corrects the perspective and brightens the background.',
  'Photo': 'Photo', 'Résultat': 'Result', 'Pivoter': 'Rotate', 'Cadrage automatique': 'Auto crop', 'Image entière': 'Whole image',
  'Feuille détectée automatiquement. Ajustez les coins si besoin.': 'Sheet detected automatically. Adjust the corners if needed.', 'Placez les quatre coins sur les bords de la feuille.': 'Place the four corners on the edges of the sheet.',
  'La feuille ne se détache pas assez du fond : placez les coins à la main.': 'The sheet does not stand out enough from the background: place the corners by hand.',
  'Création du PDF': 'Creating the PDF', 'Lecture des photos': 'Reading photos',
  'Document numérisé. Cliquez sur « OCR » pour rendre son texte sélectionnable et cherchable.': 'Document scanned. Click "OCR" to make its text selectable and searchable.',
  // compression
  'Compresser le PDF…': 'Compress the PDF…', 'PDF compressé : images allégées, texte conservé': 'Compressed PDF: lighter images, text kept', 'Niveau de compression': 'Compression level',
  "Légère : 200 ppp, idéale pour l'impression": 'Light: 200 dpi, ideal for printing', "Équilibrée : 150 ppp, lecture à l'écran et envoi par courriel": 'Balanced: 150 dpi, on-screen reading and email',
  'Forte : 100 ppp, fichier le plus léger': 'Strong: 100 dpi, smallest file',
  'Les images (pages scannées, photos) sont rééchantillonnées et recompressées. Le texte, les polices et les formulaires restent intacts. Un document sans image, ou déjà optimisé, ne gagne rien.': 'Images (scanned pages, photos) are resampled and recompressed. Text, fonts and forms stay intact. A document with no images, or one already optimised, gains nothing.',
  'Il a été enregistré sans perte de qualité.': 'It was saved with no loss of quality.',
  // erreurs techniques
  'bibliothèque de signature introuvable': 'signature library not found', 'chaîne de certificats trop longue pour la place réservée': 'certificate chain too long for the reserved space',
  'document trop volumineux pour la plage de signature': 'document too large for the signature range', 'place réservée de signature introuvable': 'signature placeholder not found',
  'moteur OCR introuvable': 'OCR engine not found', 'image illisible': 'unreadable image',
  // menus, enregistrement sous, presse-papiers, fenêtres
  'Fichier': 'File', 'Édition': 'Edit', 'Affichage': 'View', 'Pages': 'Pages', 'Outils': 'Tools', 'Aide': 'Help', 'Menus': 'Menus',
  'Enregistrer sous… (Ctrl+Maj+S)': 'Save as… (Ctrl+Shift+S)', 'Enregistrer sous': 'Save as', 'Enregistrer sous…': 'Save as…',
  'Nom du fichier : cliquez pour le modifier': 'File name: click to change it',
  'Ouvrir dans une nouvelle fenêtre…': 'Open in a new window…', 'Ouvrir dans une nouvelle fenêtre': 'Open in a new window', 'Nouvelle fenêtre': 'New window',
  'Ouvrir chaque document dans sa fenêtre': 'Open each document in its own window', 'Ouvrir ici à la place': 'Open here instead', 'Fermer': 'Close',
  "Le navigateur n'ouvre qu'une fenêtre par clic. Cliquez sur chaque document pour l'ouvrir dans sa propre fenêtre.": 'The browser opens only one window per click. Click each document to open it in its own window.',
  "Le navigateur bloque les nouvelles fenêtres : autorisez-les pour ce site (icône dans la barre d'adresse).": 'The browser is blocking new windows: allow them for this site (icon in the address bar).',
  "Vous choisirez ensuite l'emplacement du fichier.": 'You will then choose where to put the file.',
  "Le fichier sera placé dans le dossier des téléchargements, ou à l'emplacement que votre navigateur vous demandera.": 'The file will go to your downloads folder, or wherever your browser asks.',
  'Couper': 'Cut', 'Copier': 'Copy', 'Coller': 'Paste', 'Annotation coupée.': 'Annotation cut.', 'Annotation copiée.': 'Annotation copied.',
  'Page copiée.': 'Page copied.', 'Page collée.': 'Page pasted.', 'Image collée.': 'Image pasted.', 'Texte copié.': 'Text copied.',
  "Rien à coller : copiez d'abord des pages.": 'Nothing to paste: copy some pages first.',
  "Rien à coller : copiez d'abord une annotation ou une image.": 'Nothing to paste: copy an annotation or an image first.',
  "Sélectionnez d'abord une annotation, des pages ou du texte.": 'Select an annotation, pages or text first.',
  'Copie impossible ici : utilisez Ctrl+C.': 'Cannot copy here: use Ctrl+C.',
  'Exporter vers': 'Export to', 'Signer et marquer': 'Sign and mark', 'Corriger': 'Correct',
  'Exporter, protéger par mot de passe…': 'Export, password-protect…', 'Numériser à partir de photos…': 'Scan from photos…', 'Reconnaissance de texte (OCR)…': 'Text recognition (OCR)…',
  'Signature manuscrite…': 'Handwritten signature…', 'Signature numérique (certificat)…': 'Digital signature (certificate)…',
  'Modifier le texte existant': 'Edit existing text', 'Correcteur blanc': 'Whiteout', 'Caviarder': 'Redact',
  "Supprimer l'annotation": 'Delete annotation', "Dupliquer l'annotation": 'Duplicate annotation',
  'Assistant : résumé, questions, données': 'Assistant: summary, questions, data',
  'Word (.docx)': 'Word (.docx)', 'Excel (.xlsx)': 'Excel (.xlsx)', 'Markdown (.md)': 'Markdown (.md)', 'Texte brut (.txt)': 'Plain text (.txt)', 'Page courante en image (.png)': 'Current page as image (.png)',
  'Ctrl+Maj+S': 'Ctrl+Shift+S', 'Ctrl+Maj+O': 'Ctrl+Shift+O',
  // onglets
  'Documents ouverts': 'Open documents', 'Fermer le document': 'Close document', 'Ouvrir un autre document': 'Open another document',
  'Document suivant': 'Next document', 'Document précédent': 'Previous document', 'Maj+F6': 'Shift+F6', 'Ouvrir en onglets': 'Open as tabs',
  'Fermer ce document ?': 'Close this document?', 'Fermer sans enregistrer': 'Close without saving',
  // session
  'Rouvrir mes documents au lancement : activé': 'Reopen my documents at launch: on', 'Rouvrir mes documents au lancement : désactivé': 'Reopen my documents at launch: off',
  'Restauration de la session': 'Restoring your session', 'Session restaurée : votre document a été rouvert.': 'Session restored: your document has been reopened.',
  'Restauration de session activée : vos documents ouverts seront rouverts au prochain lancement. Ils sont gardés uniquement sur cet appareil.': 'Session restore is on: your open documents will be reopened next time. They are kept on this device only.',
  'Restauration de session désactivée : les documents gardés en mémoire ont été effacés de cet appareil.': 'Session restore is off: the stored documents have been erased from this device.',
  'Espace de stockage insuffisant : la session ne pourra pas être restaurée entièrement.': 'Not enough storage space: the session cannot be fully restored.',
}));

const P = [];
const p = (re, fn) => P.push([re, fn]);
p(/^(\d+) pages?$/, (m) => `${m[1]} page${s(m[1])}`);
p(/^Fichier enregistré : (.*)$/, (m) => `File saved: ${m[1]}`);
p(/^Session restaurée : (\d+) documents rouverts\.$/, (m) => `Session restored: ${m[1]} documents reopened.`);
p(/^« (.*) » contient des modifications non enregistrées\.$/, (m) => `“${m[1]}” has unsaved changes.`);
p(/^(\d+) pages copiées\.$/, (m) => `${m[1]} pages copied.`);
p(/^(\d+) pages collées\.$/, (m) => `${m[1]} pages pasted.`);
p(/^Enregistrement impossible ici \((.*)\)\.$/, (m) => `Cannot save here (${m[1]}).`);
p(/^(.+) : échec \((.*)\)$/, (m) => `${tr(m[1])}: failed (${tr(m[2])})`);
p(/^« (.*) » est illisible ou endommagé\.$/, (m) => `"${m[1]}" is unreadable or damaged.`);
p(/^« (.*) » n'est ni un PDF ni une image\.$/, (m) => `"${m[1]}" is neither a PDF nor an image.`);
p(/^« (.*) » est protégé par un mot de passe\.$/, (m) => `"${m[1]}" is protected with a password.`);
p(/^(\d+) pages? ajoutées?$/, (m) => `${m[1]} page${s(m[1])} added`);
p(/^(\d+) pages supprimées \(Ctrl\+Z pour annuler\)$/, (m) => `${m[1]} pages deleted (Ctrl+Z to undo)`);
p(/^(\d+) pages? reconnues?, (\d+) mots\.$/, (m) => `${m[1]} page${s(m[1])} recognised, ${m[2]} words.`);
p(/^(\d+) pages? déjà textuelles? ignorées?\.$/, (m) => `${m[1]} page${s(m[1])} with existing text skipped.`);
p(/^(\d+) pages? redressées?\.$/, (m) => `${m[1]} page${s(m[1])} straightened.`);
p(/^Reconnaissance du texte : page (\d+) sur (\d+)(?: \((\d+) %\))?$/, (m) => `Recognising text: page ${m[1]} of ${m[2]}` + (m[3] ? ` (${m[3]}%)` : ''));
p(/^Comparaison visuelle : page (\d+) sur (\d+)$/, (m) => `Visual comparison: page ${m[1]} of ${m[2]}`);
p(/^Chargement du modèle : (\d+) %( \(depuis le cache\)| \(téléchargement unique\))?$/, (m) => `Loading the model: ${m[1]}%` + (m[2] ? (/cache/.test(m[2]) ? ' (from cache)' : ' (one-time download)') : ''));
p(/^Modèle prêt : (.*)$/, (m) => `Model ready: ${m[1].replace('Go', 'GB').replace('Mo', 'MB').replace(',', '.').replace('qualité limitée', 'limited quality')}`);
p(/^Certificat chargé : (.*)$/, (m) => `Certificate loaded: ${m[1]}`);
p(/^Certificat créé pour (.*) \(valable 3 ans\)\.$/, (m) => `Certificate created for ${m[1]} (valid for 3 years).`);
p(/^Document signé par (.*?)(, avec horodatage certifié)?\. Ne le modifiez plus : toute modification invaliderait la signature\.$/, (m) => `Document signed by ${m[1]}${m[2] ? ', with a certified timestamp' : ''}. Do not modify it any more: any change would invalidate the signature.`);
p(/^Attention : ce certificat a expiré le (.*)\. La signature sera signalée comme non valide\.$/, (m) => `Warning: this certificate expired on ${m[1]}. The signature will be reported as invalid.`);
p(/^Conversion en (.*)$/, (m) => `Converting to ${m[1]}`);
p(/^Action impossible : (.*)$/, (m) => `Action failed: ${tr(m[1])}`);
p(/^Installation refusée : (.*)$/, (m) => `Installation refused: ${m[1]}`);
p(/^Claude n'a pas pu installer l'application \((.*)\)\.$/, (m) => `Claude could not install the app (${m[1]}).`);
p(/^(\d+) mots reconnus par OCR n'ont pas pu être inscrits dans le PDF \(écriture sans police intégrable\)\.$/, (m) => `${m[1]} words recognised by OCR could not be written into the PDF (script without an embeddable font).`);
p(/^Indiquez des plages valides entre 1 et (\d+), par exemple « 1-3, 5 »\.$/, (m) => `Enter valid ranges between 1 and ${m[1]}, for example "1-3, 5".`);
p(/^Le document compte (\d+) pages?\.$/, (m) => `The document has ${m[1]} page${s(m[1])}.`);
p(/^(\d+) pages? · (\d+) fichiers? source$/, (m) => `${m[1]} page${s(m[1])} · ${m[2]} source file${s(m[2])}`);
p(/^par exemple : (.*)$/, (m) => `for example: ${m[1]}`);
p(/^Horodatage impossible : le relais d'horodatage est injoignable \((.*)\)\.$/, (m) => `Timestamp failed: the timestamp relay cannot be reached (${m[1]}).`);
p(/^Horodatage impossible : aucun relais d'horodatage à cette adresse \((.*)\)\.$/, (m) => `Timestamp failed: no timestamp relay at this address (${m[1]}).`);
p(/^Horodatage impossible : le relais a répondu (\d+)\.$/, (m) => `Timestamp failed: the relay answered ${m[1]}.`);
p(/^(\d+) absents? du second$/, (m) => `${m[1]} missing from the second`);
p(/^(\d+) ajouts?$/, (m) => `${m[1]} addition${s(m[1])}`);
p(/^(\d+) modifications?$/, (m) => `${m[1]} change${s(m[1])}`);
p(/^(\d+) zones? différentes?$/, (m) => `${m[1]} different area${s(m[1])}`);
p(/^(\d+) pages? concernées?$/, (m) => `${m[1]} page${s(m[1])} affected`);
p(/^Aller à la page (\d+)$/, (m) => `Go to page ${m[1]}`);
p(/^Couleur (#.*)$/, (m) => `Colour ${m[1]}`);
p(/^(.*) \(état : (\w+)\)$/, (m) => `${tr(m[1])} (state: ${m[2]})`);
p(/^Modèle open source exécuté sur votre appareil : le document n'est envoyé nulle part\. Premier usage : téléchargement d'environ (.*), conservé ensuite\. Demande un ordinateur récent avec Chrome ou Edge\. Une IA peut se tromper : vérifiez les points importants dans le texte\.$/,
  (m) => `Open-source model running on your device: the document is not sent anywhere. First use: a download of about ${m[1].replace('Go', 'GB').replace('Mo', 'MB').replace(',', '.')}, kept afterwards. Needs a recent computer with Chrome or Edge. An AI can be wrong: check the important points in the text.`);
const size = (t) => t.replace(' Mo', ' MB').replace(' ko', ' kB').replace(',', '.');
p(/^Compression des images : (\d+) sur (\d+)$/, (m) => `Compressing images: ${m[1]} of ${m[2]}`);
p(/^PDF compressé : (.*) → (.*) \(−(\d+) %\)\.$/, (m) => `PDF compressed: ${size(m[1])} → ${size(m[2])} (−${m[3]}%).`);
p(/^Ce document est déjà optimisé : la compression n'apporte pas de gain \((.*)\)\.$/, (m) => `This document is already optimised: compression brings no gain (${size(m[1])}).`);
p(/^Nettoyage des pages : (\d+) sur (\d+)$/, (m) => `Cleaning pages: ${m[1]} of ${m[2]}`);
p(/^Création du PDF : page (\d+) sur (\d+)$/, (m) => `Creating the PDF: page ${m[1]} of ${m[2]}`);
p(/^Inclinaison corrigée : (.*)°$/, (m) => `Skew corrected: ${m[1].replace(',', '.')}°`);
p(/^(\d+) pages? nettoyées?(?:, dont (\d+) redressées?)?\.$/, (m) => `${m[1]} page${s(m[1])} cleaned` + (m[2] ? `, ${m[2]} straightened` : '') + '.');
p(/^« (.*) » n'est pas une image lisible\.$/, (m) => `"${m[1]}" is not a readable image.`);
p(/^Une nouvelle version de Folio est disponible \(version (\d+), vous utilisez la (\d+)\)\.$/, (m) => `A new version of Folio is available (version ${m[1]}, you are using ${m[2]}).`);
p(/^Folio est à jour \(version (\d+)\)\.$/, (m) => `Folio is up to date (version ${m[1]}).`);
p(/^Rechercher une mise à jour \(version (\d+)\)$/, (m) => `Check for updates (version ${m[1]})`);
p(/^(\d+) éléments relevés dans le document$/, (m) => `${m[1]} items found in the document`);
p(/^(\d+) autres dans l'export Excel$/, (m) => `${m[1]} more in the Excel export`);
p(/^Le modèle lit le document… (\d+) s$/, (m) => `The model is reading the document… ${m[1]} s`);
p(/^Modèle prêt : (.*) · dernière réponse en (\d+) s$/, (m) => `${tr('Modèle prêt : ' + m[1])} · last answer in ${m[2]} s`);
p(/^Page (\d+) sur (\d+)$/, (m) => `Page ${m[1]} of ${m[2]}`);
// rapport de comparaison
p(/^- Premier document : (.*)$/, (m) => `- First document: ${m[1]}`);
p(/^- Second document : (.*)$/, (m) => `- Second document: ${m[1]}`);
p(/^- (\d+) différences? de texte$/, (m) => `- ${m[1]} text difference${s(m[1])}`);
p(/^- (\d+) différences? visuelles? \(pages de même rang superposées\)$/, (m) => `- ${m[1]} visual difference${s(m[1])} (same-numbered pages overlaid)`);
p(/^### (\d+)\. (.*) \(page (\d+) → page (\d+)\)$/, (m) => `### ${m[1]}. ${tr(m[2])} (page ${m[3]} → page ${m[4]})`);
p(/^- Premier : (.*)$/, (m) => `- First: ${m[1]}`);
p(/^- Second : (.*)$/, (m) => `- Second: ${m[1]}`);
p(/^(\d+)\. Page (\d+) : (.*?)(?:, zone de (\d+) × (\d+) pt à (\d+) pt du bord gauche et (\d+) pt du haut)?$/, (m) => `${m[1]}. Page ${m[2]}: ${tr(m[3])}` + (m[4] ? `, area of ${m[4]} × ${m[5]} pt, ${m[6]} pt from the left edge and ${m[7]} pt from the top` : ''));
p(/^Motif : (.*)$/, (m) => `Reason: ${m[1]}`);
p(/^Horodatage certifié : (.*)$/, (m) => `Certified timestamp: ${m[1]}`);

const cache = new Map();
export const missing = new Set();
const FRENCH = /[àâçéèêëîïôùûœÀÉÈ«»]| (le|la|les|des|du|une|pour|dans|sur|est|vous|votre|avec) /;

function one(str) {
  if (EXACT.has(str)) return EXACT.get(str);
  for (const [re, fn] of P) { const m = str.match(re); if (m) return fn(m); }
  return null;
}
/** Traduit un texte d'interface (renvoie le texte tel quel en français ou s'il est inconnu). */
export function tr(text) {
  if (lang === 'fr' || typeof text !== 'string') return text;
  const str = text.trim();
  if (str.length < 2) return text;
  if (cache.has(str)) return text.replace(str, cache.get(str));
  let out = one(str);
  if (out == null && /[.!?] /.test(str)) {   // plusieurs phrases mises bout à bout
    let hit = false;
    const parts = str.split(/(?<=[.!?])\s+/).map((part) => { const t = one(part); if (t != null) hit = true; return t ?? part; });
    if (hit) out = parts.join(' ');
  }
  if (out == null) { if (FRENCH.test(' ' + str + ' ')) missing.add(str); out = str; }
  cache.set(str, out);
  return text.replace(str, out);
}

const SKIP = '#pages, .cpage, #outline, .cm-text, .cdel, .cins, .ai-msg, svg, textarea, script, style';
const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
function walk(node) {
  if (node.nodeType === 3) {
    if (node.parentElement?.closest(SKIP)) return;
    const t = tr(node.nodeValue); if (t !== node.nodeValue) node.nodeValue = t;
    return;
  }
  if (node.nodeType !== 1 || node.closest(SKIP)) return;
  for (const a of ATTRS) if (node.hasAttribute(a)) { const v = node.getAttribute(a), t = tr(v); if (t !== v) node.setAttribute(a, t); }
  for (const c of node.childNodes) walk(c);
}
export function initI18n() {
  document.documentElement.lang = lang;
  if (lang === 'fr') return;
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') { if (!m.target.closest(SKIP)) { const v = m.target.getAttribute(m.attributeName); if (v) { const t = tr(v); if (t !== v) m.target.setAttribute(m.attributeName, t); } } }
      else for (const n of m.addedNodes) walk(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
if (typeof window !== 'undefined') window.__i18nMissing = missing;
