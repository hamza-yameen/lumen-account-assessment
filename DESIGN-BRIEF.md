# Design brief (Part C)

Lumen is growing fast: many more salons, more managers, more orders, and
offices in more time zones. The account health view you built in parts A
and B works on a laptop with a year of data for a few dozen salons. It
will not stay that way.

Write `DESIGN.md` (1 to 2 pages) on how account health should work at
Lumen's real size, on our production stack (PostgreSQL). Cover:

- how and when health is computed, and how fresh it needs to be;
- the data model and the indexes or other structures you would add;
- what happens when orders are corrected after the fact;
- how the two notes in `NOTES/` affect your design;
- what you would build first, and what you would leave until later.

Diagrams are welcome (ASCII or a picture). State the numbers your design
depends on and where they came from. If you need facts we have not given
you, ask, or say what you assumed.
