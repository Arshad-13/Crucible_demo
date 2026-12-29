# Crucible: Round 1 proof of concept

Team GAMA, SVNIT Surat. Goa Buildathon '27, Round 1, Open Innovation.

A small browser demo of one idea: code learned from an AI agent's past decisions can pass every
recorded case and still be wrong. Crucible attacks that code, repairs it, and trusts it only after
the attacks stop finding mistakes.

> **This is a Round 1 proof of concept.** It is separate from the code we will write at the final,
> where the plan is a Python system with a real AI model. Nothing here is that product.

![Step 2: attacks break code that passed every recorded case](docs/crucible-step2-1920x1080.png)

## What it shows

1. **Learn.** A decision tree is trained on 300 recorded refund requests and shown as readable code.
   It passes all 300.
2. **Attack.** 100 made-up requests test that code. Every wrong answer is listed, and one is
   explained in plain words.
3. **Repair.** The attacks and their correct answers join the training examples, and the code is
   learned again. This repeats until 300 attacks in a row find nothing. A receipt is then issued.
4. **Try to break it.** You enter any request and see both answers and who handled it. Changing the
   refund window cancels the receipt at once, and the shortcut switches off.

## What is simulated, and what is real

| Part | In this demo |
| --- | --- |
| The large AI model | **Simulated.** Four fixed policy rules stand in for it. No AI model is called. |
| Customer requests | **Simulated.** Made by a seeded random generator, not real customer data. |
| The shortcut | Real. A decision tree (CART, Gini impurity) trained in your browser. |
| Attacks, repair, receipt, router | Real. They run live in your browser. |
| Numbers on screen | Calculated from the current run. None are typed in. |

The attacker sees only the shortcut's code and the recordings. It never sees the policy.

The screen updates while the attacks run: one attack per screen refresh in step 2 and ten in step 3.
This lets you watch them. Nothing is worked out in advance and replayed.

## The default run

The page opens on seed 69. `npm run find-seed` picks the smallest seed that matches the example in our
PPT: the code is short, passes all 300 recordings, and gets a VIP customer on day 40 wrong because no
recorded VIP asked after day 30. Only the seed is chosen. No data or result is edited.

**New random run** picks another seed. The seed is in the page address (`?seed=69`), so any run can be
repeated. `?rounds=2` lowers the safe limit on rounds, to show what happens when it is reached.

## Test with a real AI model

On 29 December 2026 we repeated the test with a real open model, Qwen3 8B (4-bit, run in Ollama), as the
refund agent. It was given the same policy in words and answered 15,321 made-up requests. This was a
recorded test, separate from the live demo. The figures are in `src/data/real-model-test.json`, and the
page shows them under "We also tested this with a real AI model".

| | Thinking on (1 run) | Thinking off (average of 3 runs) |
| --- | --- | --- |
| First code passed its 300 recordings | Yes | Yes, all 3 |
| First 100 attacks that broke it | 14 | 26 |
| Wrong on unusual requests: recordings only | 62% | 30.5% |
| Plus everyday requests | 45.5% | 25% |
| Plus the same number of attacks | 0.5% | 12.9% |
| The model itself broke the policy on unusual requests | 0.5% | 26% |
| Receipt | Earned after 1,000 attacks | Refused, after 1,700 attacks each |

"Wrong" means the code's answer differed from the model's. Each percentage comes from 200 (thinking on) or
300 (thinking off) unusual requests per run.

- When the model followed the policy, attacks repaired the code. When it often broke the policy, the
  attacks kept finding mistakes and no receipt was issued.
- **Code learned from a model copies its mistakes.** In one thinking-off run, the attacks made the code
  match the model better but break the policy more often on unusual requests (9% before, 26% after).
- This is one small model, one simple policy and only one thinking-on run. Requests were given as four
  clear fields, not typed messages. Disputed answers were not asked again.

## Limits

- **The live demo's policy is simple and never contradicts itself.** A real AI model can be wrong, and
  that changes the result. See "Test with a real AI model" above.
- **A decision tree always passes its own training examples.** That is why "300 of 300" proves so little.
- **A receipt is strong evidence, not proof.** We ran seeds 1 to 500 (`npm run measure -- 500`). All 500
  earned a receipt. We then tried 5,000 fresh unusual requests on each approved shortcut and found no
  mistakes. Before the attacks, the first shortcuts got about 50% of those requests wrong on average.
  "Unusual" means drawn evenly from all values the attacker may use, which is far stranger than real traffic.
- **Only two kinds of attack are used:** testing both sides of each limit, and changing fields of
  recorded requests. Reworded messages and hostile text are not covered.
- **Not included:** typed messages, a person approving the receipt, repeated checks of disputed answers,
  and sampling of live answers.
- **The counter counts calls, not money.** Testing calls are counted separately. After a policy change
  they include asking again about every saved case.
- **The PPT's numbers come from a separate, larger simulation**, averaged over 20 runs. They will not
  match this demo. If a number happens to match, it is a coincidence.

## Run it yourself

Needs Node.js 24.

```
npm ci
npm run dev             # open the address it prints
npm test                # unit tests
npm run build           # type check and production build, in dist/
npm run check:browser   # walks through the built site in Chrome at four screen sizes
```

## Where things are

- `src/sim/`: the simulation. It has no interface code.
- `src/ui/`, `src/App.tsx`, `src/styles.css`: the interface.
- `tests/`: policy order and limits, learning, repair loop, router and policy change.
- `scripts/`: seed search, measurements over many seeds, and the browser check.

The font is Carlito (SIL Open Font License), bundled with the site for devices without Calibri.
