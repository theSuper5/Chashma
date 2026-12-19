# Stage 2.2: Fixes from the Parivahan home page test

Tested 0.2.1 on parivahan.gov.in (home): 51 → 34 problems, 10 fixes. Looking at what the screen reader is given showed three things to fix.

| Finding | Cause | Fix in 2.2 |
| --- | --- | --- |
| Four arrow-icon links named **"Next"** (wrong) | In service cards, an arrow-icon link sits next to "Read More" and goes to the **same address**. Rule 3 saw "arrow" in the class name | New first clue: an unnamed link next to a named link with the same address takes that link's name; if that name is generic ("Read More"), it takes the card's heading instead, e.g. **"mParivahan"** |
| Four clickable arrow icons reported as fake buttons | Arrow `<i>` icons with a pointer cursor, right next to a real "Read More" link | Not a barrier: keyboard users use the link. The check now skips icons with no text that sit beside a real link |
| 28 × "content outside page sections" | The home page has no main area, and no form for Rule 5 to use | New rule: with no main area, mark the element holding the most headings (at least 3) that does not contain the navigation, header, search or footer |

## Files

| File | Change |
| --- | --- |
| `src/repair/names.ts` | `sameHrefLabel()`: clue 0 for icon links |
| `src/repair/clues.ts` | `isGenericLinkText()` ("Read more", "Click here", …) |
| `src/content/customChecks.ts` | `isRedundantIcon()`: skips icons beside a real link |
| `src/repair/landmarks.ts` | `repairMainByHeadings()` |
| `src/repair/index.ts` | Runs it last, after banner and search are marked |
| `tests/clues.test.ts` | 1 new test (19 in total) |
| `test-pages/gov-portal.html` | Now has no `<main>`, plus two service cards copying the Parivahan patterns |

## Results on test pages

| Page | Before | After | Fixes |
| --- | --- | --- | --- |
| `results-form.html` | 13 | 1 | 13 |
| `gov-portal.html` | 13 | 1 | 12 |

## Check on Parivahan home

Rebuild, reload, open parivahan.gov.in and record the new numbers in `test-pages/README.md`. Expect the four "Next" fixes to become "mParivahan", "PUCC", "eChallan System", "Vahan Green Sewa"; the four fake-button problems to disappear; and most of the 28 region problems to go.
