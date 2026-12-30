# TW-Editor

[English](README.md) · **Français**

![État](https://img.shields.io/badge/%C3%A9tat-exp%C3%A9rimental-orange)
![TiddlyWiki](https://img.shields.io/badge/TiddlyWiki-%E2%89%A55.4.0-blue)

Un plugin TiddlyWiki qui remplace l’éditeur de texte par CodeMirror 6 : WikiText en couleurs, mode prose, complétion, curseurs multiples, recherche et vérifications pendant l’écriture. L’interface est en français et en anglais.

## Présentation

- **Prose ou code** : un tiddler en WikiText a presque l’aspect qu’il aura une fois enregistré, avec des en-têtes plus grands et la police du texte. Seul le code garde la police du code : macros, widgets, balises HTML, filtres, classes et styles.
- **WikiText lu comme TiddlyWiki le lit** : les couleurs viennent d’une analyse de la syntaxe, blocs de code et filtres imbriqués compris.
- **Complétion** : liens, images, macros, widgets avec leurs attributs et leurs valeurs, opérateurs de filtre, tags, champs, fragments de texte.
- **Aide à l’écriture** : balises fermantes, éléments de liste, repli des sections, avertissement sur une balise laissée ouverte ou sur un opérateur de filtre mal écrit.
- **Tous les thèmes, toutes les palettes** : l’éditeur prend les couleurs de la palette du wiki. Un thème peut aussi colorer lui-même la syntaxe.

L’onglet `readme` du plugin explique comment s’en servir. Ses réglages se trouvent dans le panneau de contrôle, onglet Paramétrage.

## Installation

**Démo en ligne** : [nikorion.github.io/TW-Editor](https://nikorion.github.io/TW-Editor/), pour essayer le plugin avant de l’installer.

**Depuis la bibliothèque de plugins nikorion** (TiddlyWiki propose ensuite chaque nouvelle version en mise à jour) :

1. Sur [nikorion.github.io/TW-Plugin-Library](https://nikorion.github.io/TW-Plugin-Library/), glissez le bouton **Bibliothèque de plugins nikorion** sur votre wiki (une fois par wiki).
2. Ouvrez *Panneau de configuration → Plugins → Obtenir d’autres plugins → Ouvrir la bibliothèque de plugins*, choisissez l’onglet nikorion et installez **Editor**.

**À la main** : téléchargez [`TW-Editor-Plugin.json`](https://nikorion.github.io/TW-Editor/TW-Editor-Plugin.json) et glissez-le sur votre wiki, puis rechargez la page.

Il demande TiddlyWiki 5.4.0 ou plus récent.

> [!WARNING]
> Ne gardez pas deux éditeurs CodeMirror dans le même wiki : ils se disputeraient les mêmes tiddlers. Retirez d’abord l’autre, par exemple celui d’oeyoews ou celui de BurningTreeC.

## Développement

Clonez [tw-dev](https://github.com/nikorion/tw-dev) à côté de ce dépôt : `pnpm dev` s’en sert.

```sh
pnpm install
pnpm engine         # src/editor/modules/engine.min.js, à partir de engine/
pnpm engine:watch   # de même, à chaque modification
pnpm dev            # wiki de développement, rechargé à chaud ; l'adresse s'affiche au démarrage
pnpm build          # dist/TW-Editor-Plugin.json et docs/ (wiki de démonstration)
```

Lancé seul, `pnpm build` a besoin de `TIDDLYWIKI_PLUGIN_PATH` : donnez-lui un dossier où `nikorion/editor` mène à `src/editor`.

Le wiki de dev prend le thème Folio dans les sources locales de [TW-Themes](https://github.com/nikorion/TW-Themes). La démo ne le contient pas : elle charge le thème publié à son ouverture (`demo/online-theme.tid`), et s’ouvre avec Vanilla si elle n’y parvient pas.

### Où se trouve quoi

| Dossier | Contenu |
|---|---|
| `engine/` | JavaScript de l’éditeur, en modules |
| `engine/wikitext/` | Analyse du WikiText |
| `src/editor/` | Le plugin, tel que TiddlyWiki le charge |
| `src/editor/language/` | Textes, un dossier par langue |
| `wiki/` | Wiki de développement et démonstration |

CodeMirror est livré en dizaines de paquets npm, que TiddlyWiki ne peut pas charger un à un. `scripts/build-engine.cjs` les réunit avec `engine/` dans un seul fichier. Ce fichier est versionné : on peut construire le plugin sans le refaire. Après une modification dans `engine/`, lancez `pnpm engine` et versionnez les deux.

### Ajouter un réglage

1. Donnez sa valeur par défaut dans `src/editor/default-config.multids`.
2. Ajoutez son nom à un groupe de `src/editor/settings/groups.multids`.
3. Si ce n’est pas un interrupteur, indiquez-le dans `src/editor/settings/controls.multids` : `text`, ou la liste de ses choix.
4. Écrivez ses textes `Caption` et `Hint` dans `settings.multids`, pour chaque langue.
5. Lisez-le dans `engine/` avec `conf.<nom>()`. `typingPause` fait exception : `src/editor/modules/typing-pause.js` le lit, car il agit sur tous les champs de texte du wiki.

### Ajouter une langue

Copiez `src/editor/language/fr-FR/` sous le code de la langue, puis traduisez ses fichiers. Un texte absent s’affiche en anglais. `phrases.multids` contient les textes de CodeMirror lui-même, qui ont pour nom le texte anglais.

### Étendre l’éditeur depuis un autre plugin

Un module de type `nk-editor-extension` ajoute des extensions de CodeMirror, et peut afficher un autre texte que celui du tiddler. L’en-tête de `engine/extensions/addOns.js` décrit ce qu’il exporte ; `src/dev-lingo/modules/editor.js`, dans [tw-dev](https://github.com/nikorion/tw-dev), en est un exemple.

### Colorer la syntaxe depuis un thème

L’éditeur donne à chaque morceau de code une classe stable : `tok-keyword`, `tok-heading`, `tok-lang-css`… Un thème qui met ces classes en forme définit la variable CSS `--codemirror-6-tok-colours` sur `:root`. L’éditeur ne charge alors ni One Dark ni GitHub Light.

### Mettre CodeMirror à jour

Les versions des paquets sont fixées dans `package.json`. Mettez-les à jour ensemble, lancez `pnpm engine`, puis essayez l’éditeur : plusieurs copies de `@codemirror/state` ou de `@codemirror/view` le casseraient, d’où les `overrides` de `pnpm-workspace.yaml`.

## Crédits

Cet éditeur doit son existence à deux personnes, chaleureusement remerciées ici :

- **oeyoews** a écrit le [plugin CodeMirror 6 pour TiddlyWiki](https://github.com/oeyoews/tiddlywiki-codemirror-6) à partir duquel celui-ci est construit. Une grande partie du code de `engine/` vient encore de là.
- **BurningTreeC** (Simon Huber) a écrit le [premier plugin CodeMirror 6 pour TiddlyWiki](https://github.com/BurningTreeC/tiddlywiki-codemirror-6), dont est né celui d’oeyoews, puis un [second](https://github.com/BurningTreeC/tiddlywiki-codemirror-parser), qui a inspiré une partie de l’aide au WikiText.

Merci aussi à Marijn Haverbeke pour [CodeMirror](https://codemirror.net). Développé avec l’aide de Claude (Anthropic) pour le code, la relecture et la documentation.

## Licence

Licence MIT : voir `LICENSE`, qui garde les mentions d’oeyoews et de Simon Huber. Les bibliothèques incluses sont citées dans l’onglet `license` du plugin.
