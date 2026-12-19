import SwiftUI
import HealthKit
import WorkoutKit

@main
struct FuelPlanApp: App {
    var body: some Scene {
        WindowGroup {
            PhonePlanner()
                .tint(Fuel.lime)
                .preferredColorScheme(.dark)
        }
    }
}

private struct PhonePlanner: View {
    @StateObject private var shelf = PlanShelf()
    @State private var proposal: Plan?
    @State private var invalid = false
    @State private var revision = UUID()
    @State private var busy = false
    @State private var clearing = false

    var body: some View {
        NavigationStack {
            if let proposal {
                PlanReview(plan: proposal, shelf: shelf, cancel: { self.proposal = nil }, done: {
                    self.proposal = nil
                })
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: Fuel.gap) {
                        SportSwitch(cycling: Binding(get: { shelf.cycling }, set: shelf.select))
                        if let plan = shelf.current {
                            WorkoutCard(plan: plan, busy: $busy)
                                .id(plan.link)
                            NavigationLink("Alle momenten") { Moments(plan: plan) }
                                .buttonStyle(FuelButton())
                        } else {
                            VStack(alignment: .leading, spacing: 10) {
                                Image(systemName: "applewatch").font(.largeTitle).foregroundStyle(Fuel.lime)
                                Text("Klaar voor je Apple Watch")
                                    .font(.system(.title2, design: .rounded, weight: .bold))
                                Text("Kies je sport en maak een plan. Start de ingeplande training straks in Work-out op je horloge.")
                                    .foregroundStyle(Fuel.secondary)
                            }.fuelCard()
                        }
                        NavigationLink {
                            PlanEditor(shelf: shelf)
                        } label: {
                            Label(shelf.current == nil ? "Maak je plan" : "Pas je plan aan", systemImage: "slider.horizontal.3")
                        }.buttonStyle(FuelButton(primary: shelf.current == nil))
                        NavigationLink("Plancode") { CodeEntry(shelf: shelf) }
                            .buttonStyle(FuelButton())
                        NavigationLink("Seintje testen") { WristCheck(cycling: shelf.cycling) }
                            .buttonStyle(FuelButton())
                        Link("Open een plan uit de webapp",
                             destination: URL(string: "https://app-phi-flame-83.vercel.app/?workoutkit=1&start=watch#log")!)
                            .frame(maxWidth: .infinity, minHeight: 44)
                        if shelf.adult {
                            Button("Lokale plannen wissen", role: .destructive) { clearing = true }
                                .frame(maxWidth: .infinity, minHeight: 44)
                        }
                    }
                    .padding(Fuel.inset).disabled(busy)
                }
                .background(Fuel.wash.ignoresSafeArea())
                .navigationTitle("FuelPlan")
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        NavigationLink("Historiek") { History() }.disabled(busy)
                    }
                }
            }
        }
        .id(revision)
        .onOpenURL { url in
            guard !busy, let plan = Plan(url: url) else {
                invalid = true
                return
            }
            proposal = plan
            revision = UUID()
        }
        .alert("Plan niet geopend", isPresented: $invalid) {
            Button("Sluiten", role: .cancel) {}
        } message: {
            Text("Controleer de link en wacht tot lopende wijzigingen zijn opgeslagen. Je bewaarde plannen blijven behouden.")
        }
        .alert("Plannen wissen?", isPresented: $clearing) {
            Button("Wis op iPhone", role: .destructive) { shelf.forget() }
            Button("Annuleren", role: .cancel) {}
        } message: {
            Text("Verwijdert je lokale plannen en leeftijdsbevestiging. Ingeplande trainingen in Work-out blijven behouden.")
        }
    }
}

private struct WristCheck: View {
    let cycling: Bool
    @State private var visible = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Fuel.gap) {
                Text("Echte testtraining").font(.title2.bold())
                Text("Voeg de testtraining toe vanuit de voorvertoning. Start ‘FuelPlan TEST 2 min’ op je Watch. Controleer of je na één actieve minuut een stapwissel voelt. Stop na twee minuten.")
                Text("Deze test kan in Gezondheid verschijnen. Je hoeft niets te eten of te drinken.")
                    .foregroundStyle(Fuel.secondary)
                if let check = Plan(checkCycling: cycling).composition() {
                    Button("Test van 2 min") { visible = true }
                        .buttonStyle(FuelButton(primary: true))
                        .workoutPreview(check, isPresented: $visible)
                } else {
                    Text("Dit toestel ondersteunt de testintervallen niet.")
                }
            }.fuelCard().padding()
        }.background(Fuel.wash.ignoresSafeArea()).navigationTitle("Polstest")
    }
}

private struct WorkoutCard: View {
    let plan: Plan
    @Binding var busy: Bool
    @State private var presented = false
    @State private var day = Date()
    @State private var message = ""

    var body: some View {
        VStack(alignment: .leading, spacing: Fuel.gap) {
            PlanSummary(plan: plan)
            Divider()
            if let workout = plan.composition() {
                if WorkoutScheduler.isSupported {
                    DatePicker("Trainingsdag", selection: $day, in: Calendar.current.startOfDay(for: Date())...,
                               displayedComponents: .date)
                        .onChange(of: day) { _, _ in message = "" }
                    Button(busy ? "Bezig…" : "Zet klaar op Apple Watch") {
                        busy = true
                        Task { await schedule(workout) }
                    }.buttonStyle(FuelButton(primary: true))
                    if !message.isEmpty {
                        Text(message).font(.callout).foregroundStyle(Fuel.aqua)
                    }
                }
                Button("Bekijk in Work-out") { presented = true }
                    .buttonStyle(FuelButton(primary: !WorkoutScheduler.isSupported))
                    .workoutPreview(workout, isPresented: $presented)
                Text("Start ‘\(plan.name)’ in Work-out op je horloge. Pauzeer en stop daar ook. Laat de telefoontimer uit.")
                    .font(.callout).foregroundStyle(Fuel.secondary)
                if let code = plan.code {
                    Text("Plancode  ·  \(code)").font(.headline.monospacedDigit()).textSelection(.enabled)
                    Text("Voor de losse Watch-app. Gebruik één route per training.")
                        .font(.footnote).foregroundStyle(Fuel.secondary)
                }
            } else {
                Text("Dit toestel ondersteunt de gekozen intervallen niet.")
            }
        }.fuelCard()
    }

    @MainActor private func schedule(_ workout: WorkoutPlan) async {
        defer { busy = false }
        let calendar = Calendar.current
        let date = calendar.dateComponents([.year, .month, .day], from: day)
        let scheduler = WorkoutScheduler.shared
        guard await scheduler.requestAuthorization() == .authorized else {
            message = "Work-out kreeg geen toestemming om te plannen. Probeer de voorvertoning."
            return
        }
        let scheduled = await scheduler.scheduledWorkouts
        let sport: HKWorkoutActivityType = plan.cycling ? .cycling : .running
        // Never duplicate or silently replace a user's plan for this sport.
        for item in scheduled where !item.complete && Plan.matchesDay(item.date, date) {
            if case .custom(let previous) = item.plan.workout, previous.activity == sport {
                message = "Er staat al een FuelPlan-training voor deze sport op die dag. Controleer ze in Work-out. Kies een andere dag of verwijder eerst het vorige plan."
                return
            }
        }
        guard scheduled.count < WorkoutScheduler.maxAllowedScheduledWorkoutCount else {
            message = "Je planning is vol. Maak plaats voor een nieuwe training."
            return
        }
        await scheduler.schedule(workout, at: date)
        let saved = await scheduler.scheduledWorkouts
        if saved.contains(where: { $0.plan.id == workout.id && Plan.matchesDay($0.date, date) }) {
            message = "Ingepland op je iPhone. Wacht tot je ‘\(plan.name)’ in Work-out op je horloge ziet voor je vertrekt."
        } else {
            message = "Nog geen bevestiging. Kijk eerst in Work-out op je horloge voor je opnieuw probeert."
        }
    }
}
