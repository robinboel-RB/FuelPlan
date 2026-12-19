import SwiftUI
import HealthKit
import UniformTypeIdentifiers

private struct TCXFile: FileDocument {
    static let tcx = UTType(importedAs: "com.garmin.tcx", conformingTo: .xml)
    static var readableContentTypes: [UTType] { [tcx] }
    let data: Data
    init(_ summary: Summary) { data = Data(summary.tcx.utf8) }
    init(configuration: ReadConfiguration) throws { throw CocoaError(.fileReadUnsupportedScheme) }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

struct History: View {
    @State private var choices: [Summary] = []
    @State private var selected: TCXFile?
    @State private var saving = false
    @State private var loading = false
    @State private var status = ""

    var body: some View {
        List {
            Section("Recente trainingen") {
                Text("Bekijk maximaal tien trainingen. Je kiest zelf of je leestoegang geeft tot work-outs in Gezondheid.").foregroundStyle(Fuel.secondary)
                Text("Exporteer één samenvatting naar ‘Op mijn iPhone’. Je route en hartslag blijven privé.").font(.footnote)
                Button(loading ? "Ophalen…" : "Lees trainingen uit Gezondheid") {
                    Task { await load() }
                }.buttonStyle(FuelButton(primary: true)).disabled(loading)
                if !status.isEmpty { Text(status).foregroundStyle(Fuel.aqua) }
            }
            .listRowBackground(Fuel.panel)
            ForEach(choices) { summary in
                Button {
                    selected = TCXFile(summary)
                    saving = true
                } label: {
                    VStack(alignment: .leading) {
                        Text(summary.start.formatted(date: .abbreviated, time: .shortened))
                        Text(label(summary)).font(.subheadline).foregroundStyle(Fuel.aqua)
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Fuel.wash.ignoresSafeArea())
        .navigationTitle("Historiek")
        .fileExporter(isPresented: $saving, document: selected, contentType: TCXFile.tcx,
                      defaultFilename: "FuelPlan") { result in
            selected = nil
            switch result {
            case .success:
                status = "Open Historiek in de webapp en kies je TCX-bestand. Verwijder het bestand na de import als je het niet wil houden."
            case .failure:
                status = "Bewaren mislukt. Probeer opnieuw."
            }
        }
    }

    private func label(_ summary: Summary) -> String {
        let sport = summary.sport == .cycling ? "Fietsen" : summary.sport == .running ? "Lopen" : "Andere"
        let distance = summary.meters.map { " · \(Int($0.rounded())) m" } ?? ""
        return "\(sport) · \(summary.seconds / 60) min \(summary.seconds % 60) s" + distance
    }

    @MainActor private func load() async {
        guard HKHealthStore.isHealthDataAvailable() else {
            status = "Gezondheid is niet beschikbaar op dit toestel."
            return
        }
        loading = true
        choices = []
        status = ""
        defer { loading = false }
        do {
            let store = HKHealthStore()
            try await store.requestAuthorization(toShare: [], read: [HKObjectType.workoutType()])
            let query = HKSampleQueryDescriptor<HKWorkout>(
                predicates: [.workout()], sortDescriptors: [SortDescriptor(\.startDate, order: .reverse)], limit: 10
            )
            let rows = try await query.result(for: store)
            guard !Task.isCancelled else { return }
            choices = rows.compactMap { workout in
                guard workout.duration >= 1, workout.duration < 1e9 else { return nil }
                let sport: Summary.Sport
                let measure: HKQuantityTypeIdentifier?
                switch workout.workoutActivityType {
                case .running: sport = .running; measure = .distanceWalkingRunning
                case .cycling: sport = .cycling; measure = .distanceCycling
                default: sport = .other; measure = nil
                }
                let meters = measure.flatMap {
                    workout.statistics(for: HKQuantityType($0))?.sumQuantity()?.doubleValue(for: .meter())
                }.flatMap { $0 >= 0 && $0 < 1e9 ? $0 : nil }
                return Summary(sport: sport, start: workout.startDate,
                               seconds: Int(workout.duration.rounded()), meters: meters)
            }
            status = choices.isEmpty ? "Geen trainingen zichtbaar. Controleer je toestemming en synchronisatie." :
                "Tik op de training die je als TCX wil bewaren."
        } catch {
            status = "Ophalen lukt niet. Controleer je toestemming in Gezondheid en probeer opnieuw."
        }
    }
}
