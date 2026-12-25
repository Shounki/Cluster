# BBC Cluster 0.2.1

A cluster theme for one 2021 M4 (G82, manual, iDrive 7): **Road**, **Sport** (M1) and **Track** (M2).
Tested on a computer with a stand-in for the car. **It has not run in a car yet.** Do the first test parked.

The Mac test bench is in `bbc-cluster.zip`, not in this repository.

## 2. Give the Store a place to read it from

**GitHub:** make a repository and put the *contents* of this folder in it, so that `mgu-repo.json` is on its front page.
In the car: MGU Store > **Sources > Add source**, type `your-name/bbc-cluster`, choose **Branch > main**. A private
repository also needs Settings > **Accounts** in the Store.

**Or a USB stick** (FAT32 or exFAT): make a folder `mgu-repo` on it and copy the whole `bbc-cluster` folder into that.

Either way the head unit builds the app itself. Do not install a package built on the Mac: it has no BMW SDK in it.

## 3. Install it: parked, outdoors or ventilated, parking brake on

1. In the MGU Store check **cluster-render** (0.9.0 or newer). For the phone's map, **Maps on cluster** as well.
2. Switch your other cluster themes Off or uninstall them. Two themes would fight over the panel. Keep the Store,
   cluster-render, Maps on cluster and the deploy tool.
3. In the Store: **Store > BBC Cluster > Install** (from the source above). The build takes some minutes.
4. Restart the head unit if the Store asks for it.
5. Open **BBC Cluster** on the centre screen. Doors closed, engine on.

## 4. Check while parked, before driving

- **Off** on the page brings BMW's cluster back. Try this first, twice.
- Open a door: BMW's cluster comes back. Unbuckle: BMW's belt light shows over the theme.
- **Play demo**: 12 s each of Road, Sport and Track.
- **Test grid**: photograph it from the driver's seat. It shows what your hood hides.
- Press M1, M2, then the button again to leave; press BC. Photograph the page's lines.
- Compare speed, revs, fuel and oil temperature with BMW's cluster (Off) at idle, then on a slow drive with a passenger.

If the theme misbehaves: **Off** on the page, or uninstall it in the Store.

## What it does not do

- It never writes to the car. Boost and IAT are read requests to the engine unit, only while a page shows them
  (*Read boost and IAT from the engine* turns them off).
- **No traction control state.** No live signal for it is known, so it is not shown. BMW's own DSC light stays the authority.
- HP and TQ are the engine unit's own calculated crank figures, not a dyno's. With a tune that does not rescale the
  torque model they can read wrong. The white marks are the peaks of this drive.
- Setup: the engine comes from the car. Chassis, steering and brakes come from it too if it names them; if not, the page
  shows the M1 / M2 setup saved under **All settings** and says "saved setup". Change it there when you change M1 or M2 in
  the car. With no M button on it shows `--`.
- If the car sends no gear, the gear is worked out from revs and speed; with the clutch in it shows a dash.
- The revs and speed are for the driver's comfort, not a certified speedometer.

## When BMW's cluster comes back by itself

An open door, a new warning message (15 s), 37 degF and falling (15 s), no fresh speed or revs, an error, or BMW wanting the panel.
If the app hangs, the theme fades out within about 2 s.

Use the roll timer on a closed course. Credits: `apps/bbc_cluster/NOTICE`, `LICENSES/`.
