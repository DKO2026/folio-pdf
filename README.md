# Folio PDF

Lecteur et éditeur de PDF qui fonctionne entièrement dans le navigateur : aucun fichier n'est envoyé sur un serveur.

[![Ouvrir et installer Folio PDF](https://img.shields.io/badge/Ouvrir_et_installer-Folio_PDF-0f6b4f?style=for-the-badge)](https://dko2026.github.io/folio-pdf/)

**→ https://dko2026.github.io/folio-pdf/** (ou https://folio-pdf-three.vercel.app)

Interface en français et en anglais : la langue suit celle du navigateur, et se change dans le menu ⋯ (« Language: English » / « Langue : Français »).

## Installer l'application

Ouvrez le lien ci-dessus, puis :

- **Ordinateur (Chrome, Edge)** : cliquez sur le bouton « Installer » en haut à droite de Folio, ou sur l'icône d'installation dans la barre d'adresse. Folio s'ajoute à vos applications, avec sa propre fenêtre et son icône.
- **Mac (Safari)** : menu Fichier → « Ajouter au Dock ».
- **iPhone, iPad** : dans Safari, bouton Partager → « Sur l'écran d'accueil ».
- **Android** : menu ⋮ → « Installer l'application ».

Une fois installée, l'application fonctionne aussi hors ligne.

## Fonctions

- **Barre de menus** : Fichier, Édition, Affichage, Pages, Outils, Aide ; chaque commande avec son icône et son raccourci, navigation au clavier.
- **Enregistrer / Enregistrer sous** (Ctrl+S, Ctrl+Maj+S) : choix du dossier et du nom dans Chrome, Edge et l'application installée ; les enregistrements suivants réécrivent le même fichier. Ailleurs, choix du nom puis téléchargement.
- **Couper, copier, coller** (Ctrl+X, C, V) : annotations, d'une page ou d'une fenêtre à l'autre ; images du presse-papiers (captures d'écran) ; pages en mode Organiser.
- **Plusieurs documents en onglets** : chaque fichier ouvert reçoit son onglet en haut de la fenêtre (F6 pour passer de l'un à l'autre) ; annotations, annulation, zoom et position sont conservés par document. Une fenêtre séparée reste possible à la demande (Fichier › « Ouvrir dans une nouvelle fenêtre… »).
- **Restauration de session** : à la réouverture, Folio rouvre les documents laissés ouverts, avec leurs onglets, annotations, rotations, champs de formulaire, texte OCR, zoom et position de lecture. Tout est gardé dans le navigateur de l'appareil (IndexedDB), rien n'est envoyé. Désactivable dans Fichier › « Rouvrir mes documents au lancement », ce qui efface les documents gardés.
- Lecture : défilement continu, zoom, recherche, signets, miniatures
- Modification du texte existant : cliquez sur une ligne et réécrivez-la, la taille, la couleur, le fond et le style de police sont repris
- Annotation : surligneur, texte, notes, dessin, formes, tampons, signature, images
- Formulaires PDF : remplissage, valeurs conservées à l'enregistrement
- Pages : réordonner, pivoter, dupliquer, supprimer, extraire, fusionner, diviser
- Numérisation : photos d'un document papier transformées en PDF (détection de la feuille, redressement de la perspective, fond éclairci)
- Nettoyage des pages scannées : fond éclairci, redressement automatique, bords blanchis, noir et blanc net
- OCR : reconnaissance du texte des pages scannées (français, anglais, espagnol, allemand, italien, portugais, néerlandais, polonais, russe, arabe, chinois simplifié, japonais), avec redressement des pages de travers ; le PDF enregistré devient cherchable
- Assistant (français, anglais) : résumé du document et réponses à des questions avec renvoi aux pages ; analyse rapide par extraction, ou IA open source exécutée sur l'appareil (WebLLM : Qwen2.5, Phi-3.5), sans envoi du document
- Extraction de données : parties, personnes, dates, montants, délais, références, identifiants et coordonnées relevés en tableau, export Excel, fiche de synthèse par l'IA locale
- Comparaison de deux PDF : différences de texte mot à mot et différences visuelles (images, tracés, mise en forme), vue côte à côte, liste des changements, rapport exportable
- Caviardage réel : le contenu masqué est supprimé du fichier enregistré
- Signature numérique avec certificat (.p12/.pfx, PKCS#7 SHA-256), mention visible facultative, création d'un certificat auto-signé
- Horodatage certifié de la signature (RFC 3161, services gratuits : Sectigo, FreeTSA, DigiCert), via un petit relais à héberger
- Compression : images rééchantillonnées et recompressées (trois niveaux), texte, polices et formulaires conservés
- Protection par mot de passe à l'export (chiffrement AES 256 bits) ; les PDF protégés s'ouvrent avec leur mot de passe et restent modifiables
- Export : PDF (standard ou aplati en images), Word, Excel, Markdown, texte, PNG

## Lancer en local

Aucune compilation. Servez le dossier avec n'importe quel serveur statique :

    python3 -m http.server 8765

puis ouvrez http://localhost:8765.

## Horodatage certifié : le relais

Les services d'horodatage n'acceptent pas les appels venant d'un navigateur. Le fichier `api/tsa.js` est un relais minimal : il transmet la demande d'horodatage (une empreinte de 32 octets, jamais le document) et renvoie la réponse.

Il est déployé avec le projet sur Vercel : https://folio-pdf-three.vercel.app (relais à `/api/tsa`). La version GitHub Pages l'utilise par défaut ; chaque `git push` redéploie les deux hébergements.

Les services proposés (Sectigo, FreeTSA, DigiCert) sont gratuits, tout comme l'hébergement du relais sur l'offre gratuite de Vercel.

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
- `js/assistant.js` : assistant (extraction, et modèles open source via WebGPU)
- `js/compare.js` : comparaison de documents
- `js/sign.js` : signature numérique et horodatage
- `js/main.js` : commandes, dialogues, raccourcis
- `vendor/` : pdf.js (affichage), pdf-lib (écriture) et tesseract.js (OCR), copiés depuis npm

## Limites

Le texte modifié est masqué puis réécrit par-dessus : l'ancien texte reste dans le fichier sous le masque (utiliser le caviardage pour une suppression réelle).
