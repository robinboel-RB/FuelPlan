import SwiftUI
import WorkoutKit

@main
struct FuelPlanWatch: App {
    var body: some Scene {
        WindowGroup { NavigationStack { WatchPlan() } }
    }
}

private struct WatchPlan: View {
    // All settings stay on this Watch. Never infer consent from an imported
    // plan or from an activity the user started in another application.
    @AppStorage("fp.adult") private var adult = false
    @AppStorage("fp.cycling") private var cycling = false
    @AppStorage("fp.duration") private var duration = 120
    @AppStorage("fp.carbs") private var food = 0
    @AppStorage("fp.drink") private var drink = 0
    @AppStorage("fp.volume") private var volume = 0
    @State private var opening = false
    @State private var failure = ""

    private var plan: Plan? {
        Plan.onWatch(adult: adult, cycling: cycling, duration: duration, carbs: food,
                     drink: drink, volume: volume)
    }

    var body: some View {
        List {
            if let plan {
                Section {
                    Label(cycling ? "Buiten fietsen" : "Buiten lopen", systemImage: cycling ? "bicycle" : "figure.run")
                    Text("\(duration) min · \(plan.steps.count - 1) seintjes").font(.headline)
                    Button("Open in Work-out") { open(plan) }
                        .buttonStyle(.borderedProminent).tint(.green)
                    Text("Start daar je training. Laat de telefoontimer uit.").font(.footnote)
                    NavigationLink("Alle momenten") {
                        List(plan.steps.dropFirst(), id: \.start) { step in
                            VStack(alignment: .leading) {
                                Text("\(step.start) min").foregroundStyle(.secondary)
                                Text(step.label)
                            }
                        }.navigationTitle("Seintjes")
                    }
                }
            }
            Section("Mijn plan") {
                Toggle("Ik ben 18 of ouder", isOn: $adult)
                if adult {
                    Picker("Sport", selection: $cycling) {
                        Text("Lopen").tag(false)
                        Text("Fietsen").tag(true)
                    }
                    Picker("Duur", selection: $duration) {
                        ForEach(Array(stride(from: 15, through: 720, by: 5)), id: \.self) { minute in
                            Text("\(minute) min").tag(minute)
                        }
                    }
                    if duration > 75 {
                        Picker("Eten", selection: $food) {
                            Text("Uit").tag(0)
                            Text("30 g om de 60 min").tag(60)
                            Text("30 g om de 30 min").tag(30)
                        }
                    } else {
                        Text("Eten staat uit tot en met 75 min.")
                    }
                    Picker("Drinken", selection: $drink) {
                        Text("Uit").tag(0)
                        ForEach([15, 20, 30, 60], id: \.self) { minute in
                            Text("Om de \(minute) min").tag(minute)
                        }
                    }
                    if drink > 0 {
                        Picker("Bij dorst", selection: $volume) {
                            Text("Dorstcheck").tag(0)
                            ForEach([100, 150, 200], id: \.self) { ml in
                                Text("\(ml) ml").tag(ml)
                            }
                        }
                    }
                    if plan != nil {
                        Text("Je keuzes blijven hier bewaard. Open Work-out bovenaan.").font(.footnote)
                    } else {
                        Text(drink > 0 && volume * 60 > drink * 600 ?
                             "Kies een kleinere portie of meer tijd ertussen." :
                             "Kies een eet- of drinkmoment vóór de finish.")
                            .foregroundStyle(.orange)
                    }
                }
            }
            Section("Eerst testen") {
                Button("Test van 2 min") { open(Plan(checkCycling: cycling)) }
                Text("Na één actieve minuut volgt een teststap. Stop na twee minuten in Work-out.")
                    .font(.footnote)
            }
        }
        .pickerStyle(.navigationLink)
        .navigationTitle("FuelPlan")
        .disabled(opening)
        .alert("Openen mislukt", isPresented: Binding(
            get: { !failure.isEmpty }, set: { if !$0 { failure = "" } }
        )) {
            Button("Sluiten") { failure = "" }
        } message: { Text(failure) }
    }

    private func open(_ chosen: Plan) {
        guard !opening else { return }
        guard let workout = chosen.composition() else {
            failure = "Dit horloge ondersteunt de gekozen intervallen niet."
            return
        }
        opening = true
        Task { @MainActor in
            defer { opening = false }
            do { try await workout.openInWorkoutApp() }
            catch { failure = "Controleer je plan en probeer opnieuw in Work-out." }
        }
    }
}
