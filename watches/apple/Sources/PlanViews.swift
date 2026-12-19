import SwiftUI

// This state is device-local. A proposed URL or numeric code may open a
// preview. Only accepting it updates the selected sport and its saved rhythm.
final class PlanShelf: ObservableObject {
    @Published private(set) var cycling: Bool
    @Published private(set) var current: Plan?
    @Published private(set) var adult: Bool

    private let defaults: UserDefaults
    private func key(_ bike: Bool) -> String { bike ? "fp.bike.plan" : "fp.run.plan" }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        self.cycling = defaults.bool(forKey: "fp.cycling")
        self.adult = defaults.bool(forKey: "fp.adult")
        self.current = nil
        guard adult else { return }
        // Preserve the last valid choice on watches upgraded from the earlier app.
        if !defaults.bool(forKey: "fp.migrated") {
            if let old = Plan.onWatch(adult: true, cycling: cycling,
                duration: defaults.integer(forKey: "fp.duration"),
                carbs: defaults.integer(forKey: "fp.carbs"),
                drink: defaults.integer(forKey: "fp.drink"),
                volume: defaults.integer(forKey: "fp.volume")) {
                defaults.set(old.link, forKey: key(cycling))
            }
            defaults.set(true, forKey: "fp.migrated")
        }
        select(cycling)
    }

    func select(_ bike: Bool) {
        cycling = bike
        defaults.set(bike, forKey: "fp.cycling")
        if adult, let raw = defaults.string(forKey: key(bike)), let url = URL(string: raw),
           let saved = Plan(url: url), saved.cycling == bike {
            current = saved
        } else {
            current = nil
        }
    }

    func save(_ choice: Plan, confirmed: Bool) {
        guard confirmed, let link = choice.link else { return }
        adult = true
        defaults.set(true, forKey: "fp.adult")
        defaults.set(true, forKey: "fp.migrated")
        defaults.set(link, forKey: key(choice.cycling))
        select(choice.cycling)
    }

    func forget() {
        for name in [key(true), key(false), "fp.adult", "fp.cycling",
                     "fp.carbs", "fp.drink", "fp.volume", "fp.duration"] {
            defaults.removeObject(forKey: name)
        }
        current = nil
        adult = false
        cycling = false
    }
}

enum Fuel {
    static let lime = Color(red: 0.81, green: 0.98, blue: 0.41)
    static let aqua = Color(red: 0.53, green: 0.85, blue: 0.98)
    static let ink = Color(red: 0.05, green: 0.08, blue: 0.075)
    static let panel = Color(red: 0.085, green: 0.125, blue: 0.12)
    static let secondary = Color(red: 0.72, green: 0.79, blue: 0.77)
    static let wash = LinearGradient(
        colors: [Color(red: 0.12, green: 0.20, blue: 0.17), ink, .black],
        startPoint: .topLeading, endPoint: .bottomTrailing)
    #if os(watchOS)
    static let inset: CGFloat = 10
    static let gap: CGFloat = 7
    static let controlHeight: CGFloat = 42
    #else
    static let inset: CGFloat = 18
    static let gap: CGFloat = 14
    static let controlHeight: CGFloat = 52
    #endif
}

struct FuelButton: ButtonStyle {
    let primary: Bool
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(primary: Bool = false) { self.primary = primary }

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.body, design: .rounded, weight: .semibold))
            .multilineTextAlignment(.center)
            .foregroundStyle(primary ? Fuel.ink : Color.white)
            .padding(.horizontal, 8).padding(.vertical, 6)
            .frame(maxWidth: .infinity, minHeight: Fuel.controlHeight)
            .background(primary ? Fuel.lime : Fuel.panel, in: Capsule())
            .overlay(Capsule().stroke(Color.white.opacity(primary ? 0 : 0.12)))
            .contentShape(Capsule())
            .opacity(enabled ? 1 : 0.46)
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

extension View {
    func fuelCard() -> some View {
        self.padding(Fuel.inset)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Fuel.panel, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Color.white.opacity(0.10)))
    }
}

struct SportSwitch: View {
    @Binding var cycling: Bool

    var body: some View {
        HStack(spacing: 4) {
            ForEach([false, true], id: \.self) { bike in
                Button {
                    cycling = bike
                } label: {
                    Text(bike ? "Fietsen" : "Lopen")
                        .font(.system(.callout, design: .rounded, weight: .semibold))
                        .minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity, minHeight: Fuel.controlHeight - 4)
                        .foregroundStyle(cycling == bike ? Fuel.ink : Color.white)
                        .background(cycling == bike ? Fuel.lime : Color.clear, in: Capsule())
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(cycling == bike ? .isSelected : [])
            }
        }
        .padding(3).background(Fuel.panel, in: Capsule())
    }
}

// The preview reflects the planned steps. The two lanes keep simultaneous
// prompts distinct even when the display is monochrome.
private struct PlanTimeline: View {
    let plan: Plan
    var expanded = false

    var body: some View {
        VStack(spacing: 3) {
            Canvas { context, size in
                let length = max(0, size.width - 4)
                let mid = size.height / 2
                let rail = CGRect(x: 0, y: mid - 1, width: size.width, height: 2)
                context.fill(Path(roundedRect: rail, cornerRadius: 1), with: .color(Fuel.secondary.opacity(0.65)))
                let markHeight = mid - 2
                for mark in plan.timeline {
                    let x = 2 + CGFloat(mark.fraction) * length
                    if mark.food {
                        let width = tickWidth(length, interval: plan.carbs)
                        let rect = CGRect(x: x - width / 2, y: 0, width: width, height: markHeight)
                        context.fill(Path(roundedRect: rect, cornerRadius: width / 2), with: .color(Fuel.lime))
                    }
                    if mark.thirst {
                        let width = tickWidth(length, interval: plan.drink)
                        let rect = CGRect(x: x - width / 2, y: mid + 2, width: width, height: markHeight)
                        context.fill(Path(roundedRect: rect, cornerRadius: width / 2), with: .color(Fuel.aqua))
                    }
                }
            }
            .frame(height: expanded ? 26 : 16)
            .accessibilityHidden(true)
            if expanded {
                HStack {
                    Text("0 min")
                    Spacer()
                    Text("\(plan.duration) min")
                }.font(.caption.monospacedDigit()).foregroundStyle(Fuel.secondary)
                HStack {
                    if plan.carbs > 0 { Text("↑ Eten").foregroundStyle(Fuel.lime) }
                    if plan.drink > 0 { Text("↓ Dorst").foregroundStyle(Fuel.aqua) }
                }.font(.footnote.weight(.semibold))
            }
        }
    }

    private func tickWidth(_ length: CGFloat, interval: Int) -> CGFloat {
        min(4, max(0.7, length * CGFloat(interval) / CGFloat(plan.duration) * 0.5))
    }
}

struct PlanSummary: View {
    let plan: Plan

    var body: some View {
        let sport = Label(plan.sport, systemImage: plan.symbol)
            .font(.system(.headline, design: .rounded)).foregroundStyle(Fuel.lime)
        let count = Text(plan.countLabel).foregroundStyle(Fuel.secondary)
        VStack(alignment: .leading, spacing: 4) {
            #if os(watchOS)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 5) {
                    sport
                    count.font(.caption2)
                }.fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 2) {
                    sport
                    count.font(.footnote)
                }
            }
            Text("\(plan.duration) min")
                .font(.system(.title2, design: .rounded, weight: .bold)).monospacedDigit()
            #else
            sport
            Text("\(plan.duration) min")
                .font(.system(size: 43, weight: .bold, design: .rounded)).monospacedDigit()
                .accessibilityAddTraits(.isHeader)
            count.font(.subheadline)
            #endif
            PlanTimeline(plan: plan)
            if let first = plan.steps.dropFirst().first {
                Text("Na \(first.start) min · \(first.label)")
                    .font(.system(.footnote, design: .rounded, weight: .semibold))
                    .foregroundStyle(plan.carbs == first.start ? Fuel.lime : Fuel.aqua)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

struct Moments: View {
    let plan: Plan

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Fuel.gap) {
                PlanTimeline(plan: plan, expanded: true)
                Text("Bij de stapwissel").font(.headline)
                Text("Volg elk seintje één keer. Haal niets in.")
                    .font(.footnote).foregroundStyle(Fuel.secondary)
                ForEach(plan.steps.dropFirst(), id: \.start) { step in
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Na \(step.start) min").font(.footnote).monospacedDigit()
                            .foregroundStyle(Fuel.secondary)
                        Text(step.label).font(.system(.body, design: .rounded, weight: .semibold))
                            .foregroundStyle(plan.carbs > 0 && step.start % plan.carbs == 0 ? Fuel.lime : Fuel.aqua)
                    }.fuelCard().accessibilityElement(children: .combine)
                }
                Label("Einde na \(plan.duration) min", systemImage: "flag.checkered")
                    .font(.footnote).foregroundStyle(Fuel.secondary)
            }.padding(.horizontal, Fuel.inset).padding(.bottom)
        }
        .background(Fuel.ink.ignoresSafeArea())
        .navigationTitle("Seintjes")
    }
}

// Edits stay local to this screen until saved. The requested duration always
// remains exact, including web plans outside a five-minute preset.
struct PlanEditor: View {
    @ObservedObject var shelf: PlanShelf
    @Environment(\.dismiss) private var dismiss
    @State private var duration: Int
    @State private var food: Int
    @State private var drink: Int
    @State private var volume: Int
    @State private var adult: Bool
    private let cycling: Bool

    init(shelf: PlanShelf) {
        self.shelf = shelf
        cycling = shelf.cycling
        _duration = State(initialValue: shelf.current?.duration ?? 120)
        _food = State(initialValue: shelf.current?.carbs ?? 0)
        _drink = State(initialValue: shelf.current?.drink ?? 0)
        _volume = State(initialValue: shelf.current?.volume ?? 0)
        _adult = State(initialValue: shelf.adult)
    }

    private var plan: Plan? {
        Plan.onWatch(adult: adult, cycling: cycling, duration: duration, carbs: food,
                     drink: drink, volume: volume)
    }

    var body: some View {
        List {
            if !shelf.adult {
                Toggle("Ik ben 18 of ouder", isOn: $adult)
            }
            if adult {
                Section("Buiten") {
                    Picker("Duur", selection: $duration) {
                        ForEach(15...720, id: \.self) { minute in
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
                        Text("Eten uit tot en met 75 min.").font(.footnote)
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
                }
                Section {
                    if let plan {
                        PlanSummary(plan: plan)
                        NavigationLink("Alle momenten") { Moments(plan: plan) }
                        Button("Bewaar plan") {
                            shelf.save(plan, confirmed: adult)
                            dismiss()
                        }.buttonStyle(FuelButton(primary: true))
                    } else {
                        Text(drink > 0 && volume * 60 > drink * 600 ?
                             "Kies een kleinere portie of meer tijd ertussen." :
                             "Kies een eet- of drinkmoment vóór de finish.")
                            .foregroundStyle(Fuel.aqua)
                    }
                }
            }
        }
        .pickerStyle(.navigationLink)
        .navigationTitle(cycling ? "Fietsen" : "Lopen")
    }
}

struct PlanReview: View {
    let plan: Plan
    @ObservedObject var shelf: PlanShelf
    @State private var adult: Bool
    let cancel: () -> Void
    let done: () -> Void

    init(plan: Plan, shelf: PlanShelf, cancel: @escaping () -> Void, done: @escaping () -> Void) {
        self.plan = plan
        self.shelf = shelf
        self.cancel = cancel
        self.done = done
        _adult = State(initialValue: shelf.adult)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Fuel.gap) {
                PlanSummary(plan: plan)
                if plan.carbs > 0 { Text("30 g om de \(plan.carbs) min").foregroundStyle(Fuel.lime) }
                if plan.drink > 0 {
                    Text(plan.volume == 0 ? "Dorstcheck om de \(plan.drink) min" :
                            "\(plan.volume) ml bij dorst om de \(plan.drink) min")
                        .foregroundStyle(Fuel.aqua)
                }
                NavigationLink("Alle momenten") { Moments(plan: plan) }.buttonStyle(FuelButton())
                Text("Vervangt alleen je bewaarde plan voor deze sport. Je start of plant nog niets.")
                    .font(.footnote).foregroundStyle(Fuel.secondary)
                if !shelf.adult { Toggle("Ik ben 18 of ouder", isOn: $adult) }
                Button("Overnemen") {
                    shelf.save(plan, confirmed: adult)
                    done()
                }.buttonStyle(FuelButton(primary: true)).disabled(!adult)
                Button("Annuleren", action: cancel).buttonStyle(FuelButton())
            }.padding(.horizontal, Fuel.inset).padding(.bottom)
        }.background(Fuel.wash.ignoresSafeArea()).navigationTitle("Voorstel")
    }
}

struct CodeEntry: View {
    @ObservedObject var shelf: PlanShelf
    @Environment(\.dismiss) private var dismiss
    @State private var digits = ""
    @State private var selected: Plan?
    @State private var invalid = false

    var body: some View {
        Group {
            if let selected {
                PlanReview(plan: selected, shelf: shelf, cancel: { self.selected = nil }, done: { dismiss() })
            } else {
                ScrollView {
                    VStack(spacing: Fuel.gap) {
                        #if os(watchOS)
                        Text(digits.isEmpty ? "7 of 8 cijfers" : digits)
                            .font(.system(.headline, design: .rounded)).monospacedDigit()
                            .foregroundStyle(Fuel.lime)
                        ForEach(0..<4, id: \.self) { row in
                            HStack(spacing: 6) {
                                ForEach(0..<3, id: \.self) { column in
                                    key(row * 3 + column)
                                }
                            }
                        }
                        #else
                        TextField("7 of 8 cijfers", text: $digits)
                            .keyboardType(.numberPad).font(.title2.monospacedDigit())
                            .padding().background(Fuel.panel, in: Capsule())
                            .onChange(of: digits) { _, _ in invalid = false }
                        #endif
                        if invalid {
                            Text("Geen geldig plan met seintjes. Controleer de code.")
                                .foregroundStyle(.orange).font(.footnote)
                        }
                        Button("Bekijk plan", action: validate)
                            .buttonStyle(FuelButton(primary: true)).disabled(!(7...8).contains(digits.count))
                        Text("Je koos \(shelf.cycling ? "Fietsen" : "Lopen"). De plancode bevat alleen de duur en het ritme.")
                            .font(.footnote).foregroundStyle(Fuel.secondary)
                    }.padding(.horizontal, Fuel.inset).padding(.bottom)
                }
                .background(Fuel.wash.ignoresSafeArea()).navigationTitle("Plancode")
            }
        }
    }

    private func validate() {
        selected = Plan(code: digits, cycling: shelf.cycling)
        invalid = selected == nil
    }

    #if os(watchOS)
    @ViewBuilder private func key(_ index: Int) -> some View {
        if index == 9 {
            Button {
                if !digits.isEmpty { digits.removeLast() }
                invalid = false
            } label: {
                Image(systemName: "delete.left").frame(maxWidth: .infinity, minHeight: 34)
                    .contentShape(Capsule())
            }.accessibilityLabel("Wis laatste cijfer").disabled(digits.isEmpty)
        } else if index == 11 {
            Button(action: validate) {
                Image(systemName: "checkmark").foregroundStyle(Fuel.lime)
                    .frame(maxWidth: .infinity, minHeight: 34).contentShape(Capsule())
            }.accessibilityLabel("Bekijk plan").disabled(!(7...8).contains(digits.count))
        } else {
            let digit = index == 10 ? "0" : String(index + 1)
            Button {
                digits.append(digit)
                invalid = false
            } label: {
                Text(digit).monospacedDigit().frame(maxWidth: .infinity, minHeight: 34)
                    .contentShape(Capsule())
            }.disabled(digits.count >= 8)
        }
    }
    #endif
}
