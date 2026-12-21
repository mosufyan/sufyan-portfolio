# iPhone app

The portfolio as a native iPhone app: SwiftUI, iOS 26 or later, iPhone only.

## Run it

Open `Sufyan.xcodeproj` in Xcode, pick an iPhone simulator and press Run.

Debug builds answer with sample data, so trying the app never sends a real message, reply or setting. To use the real website, turn on **Settings > Use the live website**. Release builds always use the real website.

## Values only you can provide

Copy them into `Config/Local.xcconfig`, which is not committed. The names are in `Config/App.xcconfig`.

| Value | Needed for |
|---|---|
| Development team | Running on a real iPhone, TestFlight and the App Store |
| Firebase project and key | The owner's latest site settings and content |
| Google iOS client | Owner sign-in |

## How it is put together

| Folder | What is in it |
|---|---|
| `App` | Screens, games, owner space, Siri |
| `Shared` | Code used by both the app and the widgets |
| `Widgets` | Home Screen and Lock Screen widgets, controls, Live Activity |
| `Bridge` | Packs the website's own content, rules, game logic and translations for the app |
| `Tests` | Checks for content, languages, games, links and the owner lock |
| `UITests` | Real touches through the main journeys |

When website content, game rules or translations change, rebuild the bundle from the repository root:

```bash
node ios/Bridge/build.mjs
```

App-only wording is in `App/Resources/app-<language>.json`. A test fails if a language is missing a string.

## Tests

Press Command-U in Xcode. The two owner tests need a simulated face: choose **Features > Face ID > Enrolled** in the Simulator, then **Matching Face** when the prompt appears.
