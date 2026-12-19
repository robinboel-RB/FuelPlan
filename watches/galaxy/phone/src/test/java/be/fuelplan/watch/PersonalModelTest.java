package be.fuelplan.watch;

import java.util.HashMap;
import java.util.Map;
import org.junit.Test;
import static org.junit.Assert.*;

public class PersonalModelTest {
    @Test public void agreesWithMinuteEngineAndDoesNotConvertBurnToIntake() {
        Map<String,Object> p = new HashMap<>();
        p.put("weightKg","73"); p.put("age",26); p.put("gender","male");
        p.put("paceSec","330"); p.put("heightM","1.73"); p.put("bodyFatPct","11");
        p.put("restingHrBpm","38"); p.put("maxHrBpm","191"); p.put("heartRate","140");
        p.put("vo2MaxMlKgMin","63"); p.put("slopePct","1.76875"); p.put("terrainFactor","1.05");
        PhonePlan plan = new PhonePlan(60,26,PhonePlan.AUTO);
        PersonalModel model = new PersonalModel(plan,p);
        assertEquals(793.255878,model.activeKcal,.00001);
        assertEquals(73.889667,model.restingKcal,.00001);
        assertEquals(54.3501*60/4.184-model.restingKcal,model.keytelKcal,.00001);
        assertEquals(124.217274,model.carbsUsed,.00001);
        assertEquals(28.750217,model.fatUsed,.00001);
        assertEquals(0,plan.count());
        p.remove("vo2MaxMlKgMin"); p.remove("bodyFatPct");
        PersonalModel other = new PersonalModel(plan,p);
        assertTrue(Double.isFinite(other.keytelKcal));
        assertEquals(10*73+6.25*173-5*26+5,other.restingKcal*24,.00001);
        assertEquals(model.activeKcal,other.activeKcal,.00001);
        assertNotEquals(model.keytelKcal,other.keytelKcal,.01);
    }

    @Test public void noRunningCostForBikeOrUnknownInputs() {
        Map<String,Object> p = new HashMap<>();
        PhonePlan run = new PhonePlan(135,25,30,20,150,false);
        assertTrue(Double.isNaN(new PersonalModel(run,p).activeKcal));
        p.put("age",25); p.put("weightKg","70"); p.put("paceSec","330");
        assertTrue(Double.isFinite(new PersonalModel(run,p).activeKcal));
        assertTrue(Double.isNaN(new PersonalModel(run,p).fatUsed));
        assertTrue(Double.isNaN(new PersonalModel(new PhonePlan(135,25,30,20,150,true),p).activeKcal));
        p.put("sweatRateMlH","400");
        assertTrue(new PersonalModel(run,p).warning(run).contains("zweetverlies"));
        assertEquals(150,run.ml);
    }

    @Test public void automaticChangesOnlyByActiveDurationEffortAndTestedIntake() {
        Map<String,Object> p = new HashMap<>();
        int auto = PhonePlan.AUTO;
        assertEquals(60,PersonalModel.chooseInterval(120,auto,p));
        p.put("effort","hard"); p.put("testedCarbs","60");
        assertEquals(30,PersonalModel.chooseInterval(90,auto,p));
        assertEquals(60,PersonalModel.chooseInterval(89,auto,p));
        p.put("effort","steady");
        assertEquals(60,PersonalModel.chooseInterval(119,auto,p));
        assertEquals(30,PersonalModel.chooseInterval(120,auto,p));
        p.put("effort","easy");
        assertEquals(60,PersonalModel.chooseInterval(180,auto,p));
        p.put("effort","hard"); p.put("testedCarbs","30");
        assertEquals(60,PersonalModel.chooseInterval(180,auto,p));
        assertEquals(30,PersonalModel.chooseInterval(180,30,p));
        assertEquals(0,PersonalModel.chooseInterval(180,0,p));
        assertEquals(0,new PhonePlan(180,17,PersonalModel.chooseInterval(180,auto,p)).count());
    }
}
