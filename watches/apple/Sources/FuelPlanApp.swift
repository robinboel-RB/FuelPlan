import SwiftUI
import HealthKit
import WorkoutKit

@main
struct FuelPlanApp: App {
    @State private var plan: Plan?
    @State private var invalid = false
    @State private var revision = UUID()

    var body: some Scene {
        WindowGroup {
            NavigationStack {
                Group {
                    if let plan {
                        Preview(plan: plan).id(revision)
                    } else {
                        VStack(spacing: 18) {
                            Image(systemName: "applewatch").font(.largeTitle).foregroundStyle(.green)
                            Text(invalid ? "Onbekend plan" : "Plan op je Apple Watch").font(.title2.bold())
                            Text("Kies Apple Watch in FuelPlan en open je plan via Work-out.")
                                .multilineTextAlignment(.center)
                            Link("Open FuelPlan", destination: URL(string: "https://app-phi-flame-83.vercel.app/?workoutkit=1#log")!)
                                .buttonStyle(.borderedProminent)
                        }.padding()
                    }
                }
                .navigationTitle("FuelPlan")
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) { NavigationLink("Historiek") { History() } }
                }
                .onOpenURL { url in
                    plan = Plan(url: url)
                    invalid = plan == nil
                    revision = UUID()
                }
            }
        }
    }
}

private struct Preview: View {
    let plan: Plan
    @State private var presented = false
    @State private var testing = false
    @State private var day = Date()
    @State private var busy = false
    @State private var message = ""

    var body: some View {
        List {
            Section(plan.cycling ? "Buiten fietsen" : "Buiten hardlopen") {
                Text("\(plan.duration) min · \(plan.steps.count - 1) seintjes").font(.headline)
                Text("Start in Work-out op je horloge de training met de naam ‘\(plan.name)’. Pauzeer en stop daar ook. Laat de livecoach op je telefoon uit.")
                if let workout = plan.composition() {
                    if WorkoutScheduler.isSupported {
                        DatePicker("Trainingsdag", selection: $day, in: Calendar.current.startOfDay(for: Date())...,
                                   displayedComponents: .date)
                            .disabled(busy)
                            .onChange(of: day) { _, _ in message = "" }
                        Button(busy ? "Bezig…" : "Zet klaar op Apple Watch") {
                            busy = true
                            Task { await schedule(workout) }
                        }.disabled(busy)
                        if !message.isEmpty { Text(message).font(.callout) }
                    }
                    Button("Bekijk in Work-out") { presented = true }
                        .workoutPreview(workout, isPresented: $presented)
                        .disabled(busy)
                    Text("Gebruik de voorvertoning om je plan zelf toe te voegen als plannen niet lukt.")
                        .font(.footnote)
                } else {
                    Text("Deze intervallen worden hier niet ondersteund. Controleer het plan in de webapp.")
                }
            }
            if let check = Plan(checkCycling: plan.cycling).composition() {
                Section("Eerst testen") {
                    Button("Test van 2 min") { testing = true }
                        .workoutPreview(check, isPresented: $testing)
                        .disabled(busy)
                    Text("Voeg de testtraining toe vanuit de voorvertoning. Na één actieve minuut verschijnt de teststap. Stop na twee minuten op je horloge.")
                }
            }
            Section("Bij het begin van elke stap") {
                ForEach(plan.steps, id: \.start) { step in
                    HStack {
                        Text("\(step.start) min").monospacedDigit()
                        Spacer()
                        Text(step.label).fontWeight(.semibold)
                    }
                }
            }
            Text("De stapnaam blijft staan tot het volgende interval. Tel elke portie maar één keer. Haal niets in.")
        }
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
