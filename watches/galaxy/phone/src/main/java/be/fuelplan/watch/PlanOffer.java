package be.fuelplan.watch;

/** An external URI can only propose timer settings. Account and age stay on this phone. */
final class PlanOffer {
    static final String HOME = "fuelplan://home/v1";
    final String uri;
    final Transfer transfer;
    final boolean cycling;

    private PlanOffer(String uri, Transfer transfer, boolean cycling) {
        this.uri = uri;
        this.transfer = transfer;
        this.cycling = cycling;
    }

    static PlanOffer parse(String uri) {
        if (uri == null || uri.length() > 100 || !uri.startsWith(HOME + "?")) return null;
        int split = uri.indexOf("&sport=");
        if (split < 0) return null;
        String sport = uri.substring(split + 7);
        if (!"running".equals(sport) && !"cycling".equals(sport)) return null;
        Transfer transfer = Transfer.parse("fuelplan://plan/v2" + uri.substring(HOME.length(), split));
        return transfer == null ? null : new PlanOffer(uri, transfer, sport.equals("cycling"));
    }
}
