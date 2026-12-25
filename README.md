# BBC Cluster 0.8.1

A theme for one 2021 M4 (G82, manual, iDrive 7): the cluster and the head-up display in **Road**, **Sport** (M1) and
**Track** (M2), and a centre screen: a row of Home widgets, Sport gauges, My car, Media, Navigation, Theme.
Tested on a computer with a stand-in for the car. **This version has not run in a car yet.** Do the first test parked.

The Mac test bench is in `bbc-full-theme.zip`, not in this repository.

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
5. Open **BBC Cluster** on the centre screen, then its last icon, **Theme**. Doors closed, engine on.

## 4. Check while parked, before driving

- **Off** on the page brings BMW's cluster back. Try this first, twice.
- **HUD is ON** switches the head-up display alone. Test the cluster first with it off, then switch it on.
- Open a door: BMW's cluster comes back. Unbuckle: BMW's belt light shows over the theme.
- **Play demo**: 12 s each of Road, Sport and Track.
- **Test grid**: photograph it from the driver's seat. It shows what your hood hides.
- Press M1, M2, then the button again to leave; press BC. Photograph the page's lines.
- Compare speed, revs, fuel and oil temperature with BMW's cluster (Off) at idle, then on a slow drive with a passenger.

If the theme misbehaves: **Off** on the page, or uninstall it in the Store.

## The color

**Theme > Color** has the eight interior colors of the 2021 M4: Kyalami Orange, Silverstone, Yas Marina Blue, Black, Ivory White,
Fjord Blue, Fiona Red and Tartufo. It changes the cluster, the HUD, the centre screen and the seats of the drawn car at once.
Black is a graphite grey, since black would not show on a black screen. The redline and the shift light stay red; with
Fiona Red they are yellow. The colors are matched by eye, not from BMW's leather codes.

## The head-up display

- BMW's own speed and speed limit stay at the bottom left; an app cannot move them. The theme draws around them. Set BMW's
  HUD to its plainest view, so that BMW's own M rev band is not under this one.
- The BC button (end of the turn signal stalk) turns the page on the cluster and the HUD together. A turn under half a mile
  away covers the HUD's page; pressing BC shows the page for 8 seconds, then the turn comes back.
- *All settings* has its position (left / right, up / down) and the theme's own speed (off, as BMW shows it).
- The next turn comes from Apple Maps or BMW's route. For a BMW route it cannot read, the theme's HUD steps aside for BMW's card.
- Only one app can have the HUD. If another one (Redline, Cluster functions) shows there, this one stays off it.

## The steering wheel menu

- The list button opens it, the roller changes the page, a press on the roller goes from the cluster to the HUD and back.
- It needs **Controller gate 1.3.0** or newer; without it the BC button does the pages and the wheel stays BMW's.
- While the theme shows, that button and the roller do not open BMW's own list. *All settings* can turn the menu off.

## The centre screen

- It is an app: BMW's own home screen and menus stay as they are.
- Home is a row of up to twelve widgets: pull it sideways, tap one to open it. Its three dots swap, move or remove it, the
  plus at the end adds one. It cannot start CarPlay, play or skip: no way to order that is known.
- The car is this project's own drawing in 36 views, not a BMW model.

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
