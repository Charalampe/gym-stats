# Gym Stats — Compétition Départementale 92

Résultats en temps réel de la compétition de gymnastique artistique féminine du Département 92 à Rueil-Malmaison (saison 2026).

**Site live : https://charalampe.github.io/gym-stats/**

## Catégories

| Catégorie | Type |
|---|---|
| Fédérale B 7 ans | Équipe |
| Fédérale B 7-8 ans | Équipe |
| Fédérale B 7-9 ans | Équipe |
| Fédérale B 8-10 ans | Équipe |
| Trophée ID 9-11 ans | Équipe |
| Trophée ID 10-13 ans | Équipe |
| Trophée ID 10-15 ans | Équipe |
| Trophée ID 10 ans et plus | Équipe |

## Fonctionnalités

- Classement individuel avec tri/filtre par colonne, recherche, filtre par club
- Visualisation des écarts de performance (timeline proportionnelle)
- Pivot par équipe avec détail des gymnastes (dépliable)
- Pivot par club (moyennes, meilleur score)
- Comparaison par agrès (Saut, Barres, Poutre, Sol)
- Tableau des plus grands écarts entre gymnastes consécutives

## Architecture

### Page statique (GitHub Pages)

`index.html` — page autonome avec données embarquées, déployée sur GitHub Pages. Mise à jour automatique via GitHub Action (`refresh.yml`) toutes les ~2 minutes.

### Serveur live local

Pour un rafraîchissement toutes les 30 secondes pendant la compétition :

```bash
npm install playwright
npx playwright install chromium
node gym_server.js
# Ouvrir http://localhost:3092
```

## Fichiers

| Fichier | Description |
|---|---|
| `index.html` | Page statique avec données embarquées (GitHub Pages) |
| `gym_live.html` | Page front-end pour le serveur live local |
| `gym_server.js` | Serveur Node.js avec Playwright pour le live (port 3092) |
| `fetch_data.js` | Script de récupération des données (utilisé par la CI) |
| `build_page.js` | Génération de la page statique depuis `all_results.json` |
| `all_results.json` | Données brutes de l'API ffgym |

## Source des données

Données récupérées depuis [live.ffgym.fr](https://live.ffgym.fr) (API de la Fédération Française de Gymnastique) via Playwright.
