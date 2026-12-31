# Pulse Scope

Open [Weave.html](Weave.html) in a modern browser. All computation runs locally. The display is a live instrument for a digital pulse divider. Every plotted point comes from execution of the [13-byte ROM](model.js).

## Try it

1. Watch the default triangle wave alter the spacing between pulses. The page calculates the first 96 samples from a cold plan, then targets 15 samples per second. Reduced motion opens paused.
2. Change **Drive level** and **Returns per sample** while running. Choose Constant with a drive of +15 and one return per sample. The divider now emits one pulse on every sample. A drive of −15 holds it below threshold.
3. Press **Shift phase by 8** to take an extra sample with a single phase edit. Press **Pause** or select an older point in the last 96 samples. The inspection cursor shows the input digit before and after clamping, emitted pulses, elapsed clocks, shared clocks and route for that point. The totals continue to describe the whole recording. **Step** takes one new sample from the latest state.
4. Press **Replay** to reconstruct the entire input history from a new chip and empty graph. The page checks the recorded outcomes and graph receipts in order. **Reset** clears the history and keeps the controls. The recorder holds up to 8,192 samples and pauses at capacity.

## Execution

The host samples a constant signal or a 48-sample triangle, square or ramp. It multiplies by the selected signed level, rounds to the nearest integer using JavaScript Math.round and adds that drive to RAM 0, clamping to 0 through 15. A single phase edit flips the high bit of RAM 1. All other input fields come from the preceding endpoint. Each request advances by a positive number of complete returns to PC zero. The application preserves every response in the recording even if the browser renders fewer frames than requested. Backgrounding the page pauses sampling.

Let a be RAM 0 and b be RAM 1. R1 and R2 each hold one. On every return the program increments a. If the result fits in four bits, the update consumes five instructions. A carry increments b modulo sixteen. Its store sends b back to a through a SET wire. This path consumes ten instructions. A second, zero-payload ADD wire counts all returns. Between host edits the wait from a feedback write to the next pulse is exactly 16 − b returns. The sixteen successive pulse gaps add to 136 returns. An arbitrary change in a or b can alter the initial transient.

For every sample Weave starts from the edited input, with eight roots and 128 graph slots available. The [scalar engine](../../dispatch/web/compiler.js) receives a separate copy and executes every tick of the reported duration. The scalar PC must end at zero and the return wire count must equal the requested horizon. The unique return order and positive costs fix the answer at this return count. The page also checks both transfer counts, PC, registers, flags, all RAM digits, the public mask, clocks, partial return position and work accounting. If any check fails, sampling stops.

## Read the traces

* Mint gives the chip's output phase b at the end of each sample. Orange gives the signed drive before saturation. The horizontal axis counts samples. Guest clocks per sample can vary.
* Violet shows the fraction of each sample's guest clocks supplied by a link to another trajectory. A local hit on the same input can still use a stored index. The scalar check independently executes the entire sample.
* Interior and Boundary indicate the first link followed in the requested path. Built indicates local interval construction without crossing a link. Local indicates the request stayed inside a retained path and added no interval.
* The display shows the current root and slot counts, eviction totals, restoration count and the number of links followed by the latest request. A restored input is a previously cached start requested after a different start. The storage limits concern the guest execution graph. The recording and browser UI use additional memory.

The default 96-sample sweep at 282 returns and triangle level +9 records 151,225 guest clocks and 3,173 pulses. Links supply 149,035 clocks across 95 samples. Of 95 new links, 69 begin inside an interval. This deliberately short-cycle program illustrates reuse under feedback. Clock coverage is a guest-work quantity. Independent [paired benchmarks](../bench/README.md) measure wall time.

Plan creation, constructing edited input copies, engine calls and scalar checks are timed separately with performance.now. The first call is included in the engine total. Times exclude recording, graph inspection and rendering. Browser timer precision and scheduling affect them. Replay reports its own timings and checks deterministic values independently of host speed.

## Checks

Run `node verify.js` in this directory. The model test checks 8,192 interventions and a full cold replay over 2,232 input combinations. It also evaluates the divider directly with integer arithmetic, including signed overflow and carry flags. This run covered 4,583,815 clocks, 95,919 pulses, 6,136 samples following links, 4,930 new interior links, 7,899 evictions and 163 restorations. It rejected 29 altered recording fields and 18 modified engine or scalar fields.

Use `node build.js Weave.html` to regenerate the standalone file. With Python Playwright and Chromium, `python3 -B browser.py /tmp` exercises seven viewport widths offline and writes two screenshots. Set HYPER_ID4_BROWSER to choose a browser executable. The browser check includes startup, live sampling, history inspection, both extremes of the input controls, phase edits, reset, cold replay and two deliberate mismatches.
