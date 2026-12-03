# AykkToken — plateforme de matchs et tournois compétitifs

Plateforme où des joueurs Fortnite et Clash Royale s'affrontent en 1v1 avec une mise en argent réel, participent à des tournois gratuits avec cash prize, et montent dans un classement.

> Le nom du site se change dans `SITE.name` (`src/lib/config.ts`).

## Démarrer en local

```bash
npm install
cp .env.example .env.local   # puis remplis SESSION_SECRET (32+ caractères aléatoires)
npm run dev
```

Ouvre http://localhost:3000. Sans Discord ni Stripe configurés :
- **Connexion** : un formulaire « connexion de test » permet de se connecter avec n'importe quel pseudo (case « admin » pour un compte administrateur). Il est désactivé en production.
- **Dépôts** : simulés (« Dépôt de test (dev) »). Désactivés en production.

La base SQLite est créée automatiquement dans `data/arena.db`. Supprime ce fichier pour repartir de zéro.

## Fonctionnalités

| Côté joueur | Côté admin (`/admin`) |
| --- | --- |
| Connexion Discord, confirmation 18+ et acceptation des CGU | Arbitrage des litiges (choisir le gagnant ou rembourser) |
| Créer, rejoindre ou annuler un match 1v1 avec mise | Retraits : marquer payé, ou refuser (rembourse) |
| Déclarer victoire ou défaite ; deux « victoires » = litige | Statut KYC des joueurs, bannissement |
| Dépôt par carte (Stripe Checkout) | Ajustement manuel du solde (avec motif, tracé) |
| Retrait après vérification d'identité | Création de tournois, lancement, désignation du vainqueur |
| Tournois gratuits, classement 7 j / 30 j / global | Tableau de bord : commissions, soldes dus, mises bloquées |

### Comment l'argent circule
- Tous les montants sont en **centimes** (entiers). Chaque mouvement est écrit dans la table `ledger` ; `users.balance_cents` en est la somme, et la base refuse un solde négatif.
- La mise est **débitée à la création ou à l'entrée** dans un match. Le gagnant reçoit `2 × mise − commission` (10 % par défaut, `RAKE_BPS` dans `config.ts`). La commission est créditée au compte interne `house`.
- Un retrait **débite immédiatement** le solde. Si l'admin le refuse, le montant est recrédité. « Marquer payé » ne déclenche **aucun virement** : le paiement se fait à la main (banque, PayPal), puis on le marque payé.
- Toutes les opérations d'argent tournent dans des transactions SQLite (`BEGIN IMMEDIATE`) : pas de double dépense possible.

## Configuration

### Discord (connexion)
1. https://discord.com/developers/applications → *New Application* → *OAuth2*.
2. Ajoute la redirection `{APP_URL}/api/auth/discord/callback`.
3. Renseigne `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, et ton ID Discord dans `ADMIN_DISCORD_IDS`.

### Stripe (dépôts)
1. Commence avec les **clés de test** (`sk_test_...`).
2. Webhook vers `{APP_URL}/api/stripe/webhook`, événement `checkout.session.completed`. Renseigne `STRIPE_WEBHOOK_SECRET`.
3. En local : `stripe listen --forward-to localhost:3000/api/stripe/webhook`. La page de retour confirme aussi le paiement, donc le webhook n'est pas indispensable pour tester.

Attention : Stripe interdit les jeux d'argent sans **accord préalable**. Les compétitions avec mise entrent dans cette catégorie. Demande l'autorisation à Stripe avant de passer en clés live, sinon le compte risque d'être fermé.

## Déploiement
SQLite écrit dans un fichier local : il faut un serveur avec un **disque persistant** (VPS, Railway ou Fly.io avec volume, etc.). Sur un hébergement serverless (Vercel), passe d'abord à Postgres : seuls `src/lib/db.ts` et les requêtes SQL sont à adapter.

```bash
npm run build && npm start
```

## Avant d'ouvrir au public avec de l'argent réel
Le code pose les bases (âge, KYC manuel, journal comptable, litiges), mais **ce n'est pas un avis juridique**. À faire :
- [ ] **Avis d'un avocat** sur le statut légal. En France, l'ANJ encadre strictement les jeux d'argent en ligne, et les compétitions de jeux vidéo avec mise ont un cadre propre. Les règles varient selon les pays : bloquer les pays non autorisés.
- [ ] **Autorisations des éditeurs** : les CGU d'Epic Games et de Supercell encadrent l'usage commercial et les paris sur leurs jeux.
- [ ] **KYC réel** (vérification d'identité via un prestataire) et procédures anti-blanchiment.
- [ ] **Accord de Stripe** (ou d'un prestataire de paiement spécialisé) pour cette activité.
- [ ] CGU et politique de confidentialité rédigées par un professionnel (les pages `/terms` et `/responsible` sont des modèles).
- [ ] Anti-triche : vérification des résultats (captures obligatoires, API du jeu si disponible).
