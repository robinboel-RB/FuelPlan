import SwiftUI
import HealthKit
import WorkoutKit

@main
struct FuelPlanApp: App {
    @State private var plan: Plan?
    @State private var invalid = false

    var body: some Scene {
        WindowGroup {
            NavigationStack {
                Group {
                    if let plan {
                        Preview(plan: plan)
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
                }
            }
        }
    }
}

private struct Preview: View {
    let plan: Plan
    @State private var presented = false

    private var workout: WorkoutPlan {
        let intervals = plan.steps.map { part in
            var step = WorkoutStep(goal: .time(Double(part.minutes), .minutes))
            step.displayName = part.label
            return IntervalStep(.work, step: step)
        }
        let custom = CustomWorkout(
            activity: plan.cycling ? .cycling : .running,
            location: .outdoor,
            displayName: "FuelPlan \(plan.duration) min",
            blocks: [IntervalBlock(steps: intervals, iterations: 1)]
        )
        return WorkoutPlan(.custom(custom))
    }

    var body: some View {
        List {
            Section(plan.cycling ? "Buiten fietsen" : "Buiten hardlopen") {
                Text("\(plan.duration) min · \(plan.steps.count - 1) seintjes").font(.headline)
                Text("Controleer de stappen. Kies in de voorvertoning om de training toe te voegen. Start alleen op je horloge.")
                Button("Bekijk in Work-out") { presented = true }
                    .workoutPreview(workout, isPresented: $presented)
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
}
