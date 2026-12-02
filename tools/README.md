# Testing on your real phone (USB cable)

`phone.js` lets us run and inspect the app inside the **real Chrome on your Android phone**, using the cable.
It **only** talks to tabs on `http://localhost:8765/` (our test copy). It refuses every other tab.

## One-time setup (already done on this laptop)
1. Phone: Settings > About phone > tap *Build number* (or *MIUI version*) 7 times. Then Developer options > **USB debugging** on
   (on Xiaomi also **USB debugging (Security settings)**).
2. Laptop: Google's `platform-tools` (it contains `adb`) is unpacked in `C:\Users\saisk\android-tools\platform-tools`.
3. Plug in the cable, unlock the phone, tap **Allow** on "Allow USB debugging?".

## Each time
Start the test copy on the laptop first (a tiny static server on port 8765). Then, in PowerShell:
```powershell
$adb = "C:\Users\saisk\android-tools\platform-tools\adb.exe"
& $adb devices        # should say "device" (not "unauthorized")
& $adb reverse tcp:8765 tcp:8765        # the phone's "localhost:8765" now means this laptop's test copy
& $adb forward tcp:9222 localabstract:chrome_devtools_remote        # lets phone.js talk to the phone's Chrome
& $adb shell am start -a android.intent.action.VIEW -d "http://localhost:8765/" com.android.chrome
```

## Commands (run from this `tools` folder; Node is enough, nothing to install)
```
node phone.js tabs                    list our test tabs on the phone
node phone.js eval "<javascript>"     run JavaScript in the phone page and print the result
node phone.js tap "#btnRerollBar"     a real touch tap on an element, like a finger
node phone.js shot out.png            screenshot of the page only (not the whole phone)
node phone.js open http://localhost:8765/photos-lab.html
node phone.js console 8000            print console messages and errors for 8 seconds
```
Useful checks: `tests/layout-probe.js` (the bottom bars never overlap) and the photo lab self-check (button `#btnCheck`).

## When you are done
Turn **USB debugging off** in Developer options (and, if you like, tap "Revoke USB debugging authorizations").
The test copy uses its own storage (`localhost:8765`), so it never touches your real closet at the GitHub Pages address.
