# ADR 0052: Named rootstocks

## Status

Proposed (#300). Amends decision 6 of
[ADR 0021](0021-area-rules-by-habit.md) (tree beds sized by rootstock).

## Context

A tree's size, spacing, and staking depend on its rootstock. ADR 0021 sized
a tree bed by one of three classes (dwarf, semi-dwarf, standard), and the
plantings page took the rootstock as free text. Nurseries sell rootstocks by
name (M.9, Bud 9, Gisela 5), so a household knows "M.9", not which class it
is in, and free text can't be matched to a spacing.

Since v0.3.1, hedgerow-data lists named rootstocks under each class for apple,
pear, peach, sweet cherry, and other trees. Each has a name unique within its
crop, and may have a size as a percent of standard, its own spacing, whether
it needs a stake (not at all, while young, or for life), and notes. Hardiness
appears only in the notes' wording; no rootstock has a zone field.

## Decision

1. **The importer keeps named rootstocks** in one `plants.named_rootstocks`
   JSON column (migration 0029). It sits beside the three class spacings,
   which stay the fallback, and plant summaries, layout plantings, and
   plantings return it for trees. They are read and replaced whole with the
   catalog, never queried by field, so a column of their own per value would
   only add joins.
2. **A planting still records its rootstock by name** (ADR 0021): a class's
   label ("Standard") or a named rootstock's name ("M.9"). Plantings saved
   before keep their text. A name that matches neither is shown "as
   recorded" and kept until the household picks another.
3. **Picking one.** Bed View's Rootstock list and the planting editor's
   list group the crop's named rootstocks under their class, after the class
   itself ("Dwarf, name unknown"). In Bed View it is the bed's tree's
   rootstock. Picking another resizes the bed around the tree to that
   rootstock's spacing: its own if it has one, else its class's. The tree's
   new rootstock and spacing are saved before the bed, because the server
   checks a bed against its tree's saved spacing. Before a tree is placed,
   the list offers the classes, and also the named rootstocks of a tree
   picked with Place.
4. **Staking and notes** show under the list: "Stake it while it is young"
   or "Stake or trellis it for life", then the rootstock's notes.
5. **No zone warning yet.** #300 asked for a warning when the property is
   colder than the rootstock is hardy. The data has no zone to compare, and
   reading zones out of notes would be guessing. hedgerow-data#112 adds
   `minZone` to named rootstocks; #395 adds the warning once it ships.

## Consequences

+ A household picks the rootstock it bought by its name, and the tree's bed
  takes the right size and spacing.
+ The plantings page and Bed View offer the same list.
- Changing a rootstock on the plantings page records it but does not resize
  the bed; Bed View does (as ADR 0021 left it).
- Hardiness by rootstock is in the notes only until #395.
