# 191: saved generated museums

- Andy paused the generator (#10, PR #181 left open) and asked to ship the generated museums the bot had already won. Six are saved as museum files, one per quick and afternoon preset, each named after its seed so the target's label matches the picture drawn from the museum id.
- Each keeps the van spot the bot won from and the night clock it was tested with, through a new `clock` line in museum text. Travel orders now plan on what the crew knows, taken from #181, because these museums leave fixtures off the plan.
- A random seed plays a saved museum of its size and difficulty; game night has none and plays any museum.
- Proof: each museum was regenerated on current main and won by #181's search bot, and the win replays to a win on this branch.
- Surprise: the 3D cutaway test failed five of the first six. Four were electronic doors, which the test did not count as doorways though the 3D view draws them as doorways; two museums really hid a floor tile and were swapped for other winners of the same preset.
- Not done: game night museums (the crew check on main takes minutes there), and whether the fun check should run on every saved museum, which is Andy's or Chaya's call.
