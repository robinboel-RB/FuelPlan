import Foundation
import HealthKit
import WorkoutKit

// The operating system owns the only workout clock. No wall-clock reminders
// or competing HealthKit session can keep firing after a pause or stop.
extension Plan {
    func composition() -> WorkoutPlan? {
        let sport: HKWorkoutActivityType = cycling ? .cycling : .running
        guard CustomWorkout.supportsActivity(sport) else { return nil }
        var intervals = [IntervalStep]()
        for part in steps {
            let goal = WorkoutGoal.time(Double(part.minutes), .minutes)
            guard CustomWorkout.supportsGoal(goal, activity: sport, location: .outdoor) else { return nil }
            var step = WorkoutStep(goal: goal)
            step.displayName = part.label
            intervals.append(IntervalStep(.work, step: step))
        }
        let custom = CustomWorkout(activity: sport, location: .outdoor, displayName: name,
                                   blocks: [IntervalBlock(steps: intervals, iterations: 1)])
        return WorkoutPlan(.custom(custom))
    }
}
