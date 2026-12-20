# 220: the crew-sight test gets room on slow CI runners

Built: the #143 test that plays every heist with and without crew sight now has a 30 s timeout, like the random play test beside it. Its workload is unchanged: the three checked-in wins and five random heists, on museum 1 and on museum 1 with every door and the case off the plan.

Proved: on main, sharing one CPU with a single busy process, the test failed with the same `TestTimeoutError: Test timed out in 5000ms` as CI (6.6 s). On the branch the same squeeze passes. Unit tests, build and a 500-heist fuzz pass.

Surprised by: run 50642785876 shows as green, because a manual rerun passed at 3.6 s and deployed; attempt 1 had failed at 5.1 s. The test is about 2.8 s on a 4-CPU orb, so CI runners vary by almost 2x.

Not done: nothing. Trimming the workload was the other option, but each replay and both museums cover a case the check needs, so the timeout keeps it meaningful.
