import Foundation

// Minimal TCX summary for FuelPlan's local importer. Missing distance stays
// unknown. No sample stream, user/device IDs, route, heart rate or calories.
struct Summary: Identifiable {
    enum Sport: String { case running = "Running", cycling = "Biking", other = "Other" }
    let id = UUID()
    let sport: Sport
    let start: Date
    let seconds: Int
    let meters: Double?

    var tcx: String {
        let stamp = ISO8601DateFormatter().string(from: start)
        let distance = meters.map { "<DistanceMeters>\($0)</DistanceMeters>" } ?? ""
        return """
        <?xml version="1.0" encoding="UTF-8"?>
        <TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
          <Activities><Activity Sport="\(sport.rawValue)">
            <Id>\(stamp)</Id>
            <Lap StartTime="\(stamp)"><TotalTimeSeconds>\(seconds)</TotalTimeSeconds>\(distance)</Lap>
          </Activity></Activities>
        </TrainingCenterDatabase>
        """
    }
}
