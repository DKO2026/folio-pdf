# Folio PDF

Lecteur et éditeur de PDF qui fonctionne entièrement dans le navigateur : aucun fichier n'est envoyé sur un serveur.

[![Ouvrir et installer Folio PDF](https://img.shields.io/badge/Ouvrir_et_installer-Folio_PDF-0f6b4f?style=for-the-badge)](https://dko2026.github.io/folio-pdf/)

**→ https://dko2026.github.io/folio-pdf/**

## Installer l'application

Ouvrez le lien ci-dessus, puis :

- **Ordinateur (Chrome, Edge)** : cliquez sur le bouton « Installer » en haut à droite de Folio, ou sur l'icône d'installation dans la barre d'adresse. Folio s'ajoute à vos applications, avec sa propre fenêtre et son icône.
- **Mac (Safari)** : menu Fichier → « Ajouter au Dock ».
- **iPhone, iPad** : dans Safari, bouton Partager → « Sur l'écran d'accueil ».
- **Android** : menu ⋮ → « Installer l'application ».

Une fois installée, l'application fonctionne aussi hors ligne.

## Fonctions

- Lecture : défilement continu, zoom, recherche, signets, miniatures
- Modification du texte existant : cliquez sur une ligne et réécrivez-la, la taille, la couleur, le fond et le style de police sont repris
- Annotation : surligneur, texte, notes, dessin, formes, tampons, signature, images
- Formulaires PDF : remplissage, valeurs conservées à l'enregistrement
- Pages : réordonner, pivoter, dupliquer, supprimer, extraire, fusionner, diviser
- OCR : reconnaissance du texte des pages scannées (français, anglais, espagnol, allemand, italien, portugais, néerlandais, polonais, russe, arabe, chinois simplifié, japonais), avec redressement des pages de travers ; le PDF enregistré devient cherchable
- Comparaison de deux PDF : différences de texte mot à mot et différences visuelles (images, tracés, mise en forme), vue côte à côte, liste des changements, rapport exportable
- Caviardage réel : le contenu masqué est supprimé du fichier enregistré
- Signature numérique avec certificat (.p12/.pfx, PKCS#7 SHA-256), mention visible facultative, création d'un certificat auto-signé
- Horodatage certifié de la signature (RFC 3161 : Sectigo, FreeTSA, DigiCert ou service configuré), via un petit relais à héberger
- Protection par mot de passe à l'export (chiffrement AES 256 bits) ; les PDF protégés s'ouvrent avec leur mot de passe et restent modifiables
- Export : PDF (standard ou aplati en images), Word, Excel, Markdown, texte, PNG

## Lancer en local

Aucune compilation. Servez le dossier avec n'importe quel serveur statique :

    python3 -m http.server 8765

puis ouvrez http://localhost:8765.

## Horodatage certifié : déployer le relais

Les services d'horodatage n'acceptent pas les appels venant d'un navigateur. Le fichier `api/tsa.js` est un relais minimal : il transmet la demande d'horodatage (une empreinte de 32 octets, jamais le document) et renvoie la réponse.

Pour l'activer avec Vercel :

1. Sur https://vercel.com/new, importez ce dépôt et déployez-le tel quel (aucun réglage).
2. Folio est alors servi à l'adresse du projet Vercel, et le relais à `/api/tsa` : l'horodatage y fonctionne sans rien configurer.
3. Pour continuer à utiliser la version GitHub Pages, indiquez dans la boîte de signature l'adresse du relais : `https://<votre-projet>.vercel.app/api/tsa`.

Service d'horodatage personnalisé (par exemple un prestataire qualifié eIDAS) : définissez dans Vercel les variables d'environnement `TSA_URL` et, si le service demande une authentification, `TSA_AUTH` (`identifiant:motdepasse`), puis choisissez « Service configuré sur le relais ».

## Organisation

- `index.html`, `styles.css` : interface
- `js/core.js` : état, chargement des fichiers, annuler/rétablir
- `js/viewer.js` : affichage des pages, zoom, recherche
- `js/annots.js`, `js/geom.js` : annotations
- `js/textedit.js` : modification du texte existant
- `js/sidebar.js` : miniatures et opérations sur les pages
- `js/exporter.js` : assemblage du PDF final
- `js/convert.js` : conversion Word, Excel, Markdown
- `js/ocr.js` : reconnaissance de texte (Tesseract, exécuté localement)
- `js/main.js` : commandes, dialogues, raccourcis
- `vendor/` : pdf.js (affichage), pdf-lib (écriture) et tesseract.js (OCR), copiés depuis npm

## Limites

Le texte modifié est masqué puis réécrit par-dessus : l'ancien texte reste dans le fichier sous le masque (utiliser le caviardage pour une suppression réelle).
