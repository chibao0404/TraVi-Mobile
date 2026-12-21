"""Reserve the last 3 minutes of the standard macOS job for cleanup and upload."""
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

remaining = int(os.environ["B05_STOP"]) - time.time()
if remaining < 300:
    sys.exit("Insufficient time for simulator diagnostics")
process = subprocess.Popen(sys.argv[1:], start_new_session=True)
try:
    sys.exit(process.wait(timeout=remaining))
except subprocess.TimeoutExpired:
    report = Path(os.environ["RUNNER_TEMP"]) / "b05" / "ios.txt"
    report.parent.mkdir(exist_ok=True)
    with report.open("a") as stream:
        stream.write("WATCHDOG_DEADLINE\n")
    os.killpg(process.pid, signal.SIGTERM)
    try:
        process.wait(timeout=45)
    except subprocess.TimeoutExpired:
        os.killpg(process.pid, signal.SIGKILL)
    sys.exit(124)
