import SwiftUI
import WorkoutKit

@main
struct FuelPlanWatch: App {
    var body: some Scene {
        WindowGroup {
            NavigationStack { WatchPlan() }
                .tint(Fuel.lime)
        }
    }
}

private struct WatchPlan: View {
    @StateObject private var shelf = PlanShelf()
    @State private var opening = false
    @State private var failure = ""
    @State private var clearing = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Fuel.gap) {
                if let plan = shelf.current {
                    PlanSummary(plan: plan)
                    Button(opening ? "Openen…" : "Open in Work-out") { open(plan) }
                        .buttonStyle(FuelButton(primary: true))
                    Text("Start, pauzeer en stop in Work-out. Laat je telefoontimer uit.")
                        .font(.footnote).foregroundStyle(Fuel.secondary)
                    NavigationLink("Alle momenten") { Moments(plan: plan) }
                        .buttonStyle(FuelButton())
                }
                SportSwitch(cycling: Binding(get: { shelf.cycling }, set: shelf.select))
                NavigationLink {
                    PlanEditor(shelf: shelf)
                } label: {
                    Text(shelf.current == nil ? "Maak je plan" : "Pas je plan aan")
                }.buttonStyle(FuelButton(primary: shelf.current == nil))
                NavigationLink("Plancode") { CodeEntry(shelf: shelf) }
                    .buttonStyle(FuelButton())
                if shelf.current == nil {
                    Text("Kies je sport en maak hier je plan of vul de code uit FuelPlan in.")
                        .font(.footnote).foregroundStyle(Fuel.secondary)
                }
                NavigationLink("Seintje testen") {
                    ScrollView {
                        VStack(alignment: .leading, spacing: Fuel.gap) {
                            Text("Echte testtraining").font(.headline)
                            Text("Open Work-out en start de test. Na één actieve minuut verwacht je een stapwissel. Stop na twee minuten.")
                            Text("De test kan in Gezondheid verschijnen. Je hoeft niets te eten of te drinken.")
                                .foregroundStyle(Fuel.secondary)
                            Button("Test van 2 min") { open(Plan(checkCycling: shelf.cycling)) }
                                .buttonStyle(FuelButton(primary: true)).disabled(opening)
                        }.font(.footnote).padding(.horizontal, Fuel.inset)
                    }.navigationTitle("Polstest")
                }.buttonStyle(FuelButton())
                if shelf.adult {
                    Button("Plannen wissen", role: .destructive) { clearing = true }
                        .font(.footnote)
                }
            }.padding(.horizontal, Fuel.inset).padding(.bottom)
        }
        .background(Fuel.wash.ignoresSafeArea())
        .navigationTitle("FuelPlan")
        .disabled(opening)
        .alert("Openen mislukt", isPresented: Binding(
            get: { !failure.isEmpty }, set: { if !$0 { failure = "" } }
        )) {
            Button("Sluiten") { failure = "" }
        } message: { Text(failure) }
        .alert("Plannen wissen?", isPresented: $clearing) {
            Button("Wis op horloge", role: .destructive) { shelf.forget() }
            Button("Annuleren", role: .cancel) {}
        } message: {
            Text("Verwijdert je twee lokale plannen en leeftijdsbevestiging. Work-out blijft ongewijzigd.")
        }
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
