# 0019 — Photos : une table, la couverture et le cadrage sur la photo

- **Statut** : acceptée (2026-12)

## Contexte
Un vivarium n'a qu'une image, décrite par des colonnes de `vivariums` (`image_path`, `framing_*`). La galerie ([22](../features/22-gallery.md)) lui en donne plusieurs, dont une **couverture** montrée dans la cuve. Les photos du journal ([vision](../vision.md#vie-du-bac)) suivront : jointes à une entrée, dans la galerie ou non.

Il faut décider où vivent les photos, comment on désigne la couverture, à qui appartient le cadrage et comment retrouver les fichiers. Ces choix fixent la migration des photos existantes : ils sont difficiles à défaire.

## Décision
- **Une seule table, `photos`**, pour toutes les photos d'un vivarium, l'image actuelle comprise. Être dans la galerie est une propriété de la photo (`in_gallery`), pas une table ni un type de photo.
- **La couverture est marquée sur la photo** : `is_cover`, avec un index unique partiel sur `vivarium_id` (une au plus par bac) et un `CHECK` qui la garde dans la galerie.
- **Le cadrage appartient à la photo**, et non au bac : changer de couverture ne l'efface pas.
- **Aucune colonne de chemin** : les fichiers se nomment d'après l'identifiant de la photo. Une photo est immuable : son fichier n'est jamais remplacé.

## Alternatives écartées
- **`vivariums.cover_photo_id`** : la lecture est aussi simple, mais les deux tables se désignent l'une l'autre, et garantir que la couverture est une photo *du même bac*, et *de la galerie*, demande une clé composée et un contrôle applicatif.
- **Garder l'image sur `vivariums`** et n'ajouter une table que pour les autres : deux façons de stocker une photo, et changer de couverture déplacerait des données et des fichiers.
- **Cadrage sur le bac** : une couverture reprise plus tard serait à cadrer à nouveau.
- **Une table par usage** (galerie, journal) : une photo jointe à une entrée et placée dans la galerie serait à la fois dans les deux.
- **Une colonne `path`** : elle répéterait l'identifiant, et pourrait le contredire.

## Conséquences
- Toute lecture d'un vivarium qui montre une cuve ou une mini-cuve charge aussi sa couverture, en une requête pour toute la liste.
- Changer de couverture écrit deux lignes, l'ancienne puis la nouvelle, sous verrou du bac.
- Les photos existantes se reprennent sans toucher aux fichiers, déjà nommés par un UUIDv7 : il devient l'identifiant de la photo, et donne son jour d'envoi.
- Les photos du journal ajouteront le lien vers l'entrée à cette table, sans la refaire. Rien n'est prévu pour elles d'ici là.
- Recouper ou retoucher une photo déjà envoyée demanderait une nouvelle photo, puisque son fichier est immuable et mis en cache sans limite.
