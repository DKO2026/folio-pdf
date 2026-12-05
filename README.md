# Folio PDF

Lecteur et éditeur de PDF qui fonctionne entièrement dans le navigateur : aucun fichier n'est envoyé sur un serveur.

## Fonctions

- Lecture : défilement continu, zoom, recherche, signets, miniatures
- Annotation : surligneur, texte, notes, dessin, formes, tampons, signature, images
- Formulaires PDF : remplissage, valeurs conservées à l'enregistrement
- Pages : réordonner, pivoter, dupliquer, supprimer, extraire, fusionner, diviser
- Caviardage réel : le contenu masqué est supprimé du fichier enregistré
- Export : PDF (standard ou aplati en images), Word, Excel, Markdown, texte, PNG

## Lancer en local

Aucune compilation. Servez le dossier avec n'importe quel serveur statique :

    python3 -m http.server 8765

puis ouvrez http://localhost:8765.

## Organisation

- `index.html`, `styles.css` : interface
- `js/core.js` : état, chargement des fichiers, annuler/rétablir
- `js/viewer.js` : affichage des pages, zoom, recherche
- `js/annots.js`, `js/geom.js` : annotations
- `js/sidebar.js` : miniatures et opérations sur les pages
- `js/exporter.js` : assemblage du PDF final
- `js/convert.js` : conversion Word, Excel, Markdown
- `js/main.js` : commandes, dialogues, raccourcis
- `vendor/` : pdf.js (affichage) et pdf-lib (écriture), copiés depuis npm

## Limites

Pas d'OCR, pas de modification directe du texte existant, pas de protection par mot de passe à l'export.
