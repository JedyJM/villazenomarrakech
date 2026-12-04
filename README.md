# Villa Zen’O — site public

Site statique (HTML, CSS, JS, images) de la villa de la Palmeraie de Marrakech, publié par GitHub Pages depuis la racine de la branche `main` (domaine dans `CNAME`). Aucune étape de construction.

**Ce dépôt est public** : tout fichier présent ici est lisible par tout le monde sur github.com, y compris dans l’historique des commits.

## Ce que contient le dépôt

| Chemin | Rôle |
| --- | --- |
| `index.html`, `en/`, `css/`, `fonts/`, `images/`, `video/`, `404.html` | Site vitrine (français à la racine, anglais dans `en/`) |
| `js/` | Scripts communs : `config.js` (réglages de la vitrine), client du script de la villa, modèle des champs |
| `guest/` (et `guest/en/`) | Portail des invités (pages ouvertes par le lien envoyé aux invités) |
| `admin/` | Pages d’administration |
| `c/`, `g/` | Pages de redirection des liens courts |
| `mentions-legales.html`, `en/legal-notice.html` | Mentions légales |
| `robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt` | Référencement |
| `.github/workflows/sync-calendar.yml`, `scripts/`, `data/availability.json` | Robot qui met à jour le calendrier des disponibilités |
| `api/`, `vercel.json` | Fonctions et réglages utilisés seulement sur Vercel |

## Réglages de la vitrine

Les liens de réservation (Airbnb, Booking.com), le numéro WhatsApp de contact, les messages préremplis et le domaine se règlent dans `js/config.js`. Après un changement de domaine, mettre aussi à jour les URL canoniques de `index.html` et `en/index.html`, ainsi que `robots.txt`, `sitemap.xml` et `llms.txt`.

## Ce qui n’est pas dans ce dépôt

Le script Google Apps Script (serveur des demandes), la suite de tests et les notes internes sont gardés dans un dépôt privé.

`tests/verify/kbd-fields-1201.json` : liste de champs lue par le banc de test iPhone ; le reste des tests est dans un dépôt privé.
