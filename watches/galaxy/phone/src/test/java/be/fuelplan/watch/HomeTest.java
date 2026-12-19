package be.fuelplan.watch;
import android.app.*;
import android.content.*;
import android.view.*;
import android.widget.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;
import org.robolectric.android.controller.ActivityController;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk={34,35}, qualifiers="w320dp-h568dp")
@LooperMode(LooperMode.Mode.PAUSED)
public class HomeTest {
    private boolean tap(View root, String text) {
        if (root.getVisibility() != View.VISIBLE) return false;
        if (root instanceof Button && ((Button)root).getText().toString().equals(text)) {
            assertTrue(root.isEnabled());
            return root.performClick();
        }
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)root;
            for (int i=0;i<group.getChildCount();i++) if (tap(group.getChildAt(i),text)) return true;
        }
        return false;
    }

    @Test public void setupAlwaysOpensTestForSelectedWatch() {
        try (ActivityController<HomeActivity> flow = Robolectric.buildActivity(HomeActivity.class).setup()) {
            HomeActivity a = flow.get();
            View content = a.findViewById(android.R.id.content);
            String[] names = {"Garmin","COROS","Galaxy Watch","Ander horloge"};
            String[] ids = {"garmin","coros","galaxy","other"};
            for (int i=0;i<names.length;i++) {
                assertTrue(names[i],tap(content,names[i]));
                if (!ids[i].equals("other")) assertTrue(tap(content, "Via telefoon"));
                assertTrue(tap(content,"Test op mijn horloge"));
                Intent opened = shadowOf(a).getNextStartedActivity();
                assertEquals(AlertsActivity.class.getName(),opened.getComponent().getClassName());
                assertEquals("fuelplan://alerts/v1?watch="+ids[i],opened.getDataString());
                assertNull(PhoneAlarm.current(a));
            }
            for (String page : new String[]{"Home","Profiel","Historiek","Horloges"}) {
                assertTrue(page,tap(content,page));
                assertNull(PhoneAlarm.current(a));
            }
        }
    }
}
