# 0005: The lessons are compiled

**Problem.** `learn/` teaches Blood, which changes without notice. A tutorial with code that no longer compiles is worse
than none, and nobody notices by reading.

**Rule.** No Blood code is written into the page. `learn/build.py` takes it from files, and writes the site only if the
pinned compiler agrees with all of it:

- `learn/lessons` and `learn/exercises` are packages whose tests pass.
- Each file in `learn/refused` is refused with the code it is named after. The page shows the compiler's own message.
- The exercises for download, with the solutions taken out, compile and fail their tests.
- Each step of an animation points at a line that exists.

**Packages of their own.** `gluggi` does not see them, and they cannot break it. `refused` is a package only to keep its files
away from everybody else.

**A plain site.** HTML, CSS and one script by hand, no framework and nothing loaded from elsewhere. The steps of the
animations are text in the HTML, so the lessons can be read without the script. Nothing moves by itself for a reader who
has asked for less motion.

**What it cannot do.** The shell commands, the prose and the cheat sheet are not checked. Read them again when
Blood is moved.
