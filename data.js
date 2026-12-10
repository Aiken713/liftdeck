function ex(id, name, category, group, type, sets, amount, instructions) {
  return {
    id, name, category, group, type, sets, amount,
    restSeconds: category === "Strength" ? 120 : 30,
    instructions, notes: "", builtIn: true
  };
}   // <-- the ex function ends here

function bx(id, name, group, sets, seconds, restSeconds, instructions, category = "Boxing") {
  return {
    id, name, category, group, type: "time", sets, amount: seconds,
    restSeconds, instructions, notes: "", builtIn: true
  };
}   // <-- the bx function ends here

const STARTER_EXERCISES = [
  // ----- Strength -----
  ex("s_squat", "Back Squat", "Strength", "Legs", "reps", 4, 6, "Bar rests on your upper back. Brace your core, sit down and back until thighs are about parallel, then drive up through your whole foot."),
  ex("s_bench", "Bench Press", "Strength", "Chest", "reps", 4, 6, "Feet planted, shoulder blades pinched. Lower the bar to mid-chest with control, then press up. Use a spotter or safety bars for heavy sets."),
  ex("s_deadlift", "Deadlift", "Strength", "Back", "reps", 3, 5, "Bar over mid-foot, flat back, chest up. Push the floor away and stand tall, then lower the bar under control."),
  ex("s_ohp", "Overhead Press", "Strength", "Shoulders", "reps", 3, 8, "Squeeze your glutes and brace. Press the bar straight overhead, moving your head through at the top."),
  ex("s_row", "Barbell Row", "Strength", "Back", "reps", 4, 8, "Hinge forward with a flat back. Pull the bar to your lower ribs, then lower it with control."),
  ex("s_pullup", "Pull-Up", "Strength", "Back", "reps", 3, 6, "Hang with arms straight. Pull your chest toward the bar, then lower fully."),
  ex("s_rdl", "Romanian Deadlift", "Strength", "Legs", "reps", 3, 8, "Soft knees, push your hips back, and slide the bar down your thighs until you feel a hamstring stretch. Stand back up."),
  ex("s_incdb", "Incline Dumbbell Press", "Strength", "Chest", "reps", 3, 10, "Bench at a low incline. Press the dumbbells up over your chest and lower with control."),
  ex("s_latpd", "Lat Pulldown", "Strength", "Back", "reps", 3, 10, "Pull the bar to your upper chest, leading with your elbows. Control it back up."),
  ex("s_curl", "Dumbbell Curl", "Strength", "Arms", "reps", 3, 12, "Elbows pinned to your sides. Curl up, squeeze, and lower slowly."),
  ex("s_pushdown", "Triceps Pushdown", "Strength", "Arms", "reps", 3, 12, "Elbows at your sides. Press the handle down until your arms are straight, then return slowly."),
  ex("s_latraise", "Lateral Raise", "Strength", "Shoulders", "reps", 3, 12, "Light dumbbells. Raise your arms out to the sides to shoulder height, then lower slowly."),
  ex("s_legpress", "Leg Press", "Strength", "Legs", "reps", 3, 10, "Feet shoulder-width on the platform. Lower until knees are bent about 90 degrees, then press without locking your knees."),
  ex("s_lunge", "Walking Lunge", "Strength", "Legs", "reps", 3, 10, "Step forward, lower your back knee toward the floor, and drive through your front heel into the next step."),
  ex("s_hipthrust", "Hip Thrust", "Strength", "Legs", "reps", 3, 10, "Upper back on a bench, bar over your hips. Drive your hips up, squeeze your glutes at the top, and lower."),
  ex("s_facepull", "Face Pull", "Strength", "Shoulders", "reps", 3, 15, "Rope at face height. Pull toward your face with elbows high and squeeze your shoulder blades together."),
  ex("s_calf", "Calf Raise", "Strength", "Legs", "reps", 3, 15, "Rise onto the balls of your feet, pause at the top, and lower below the step if you can."),
  ex("s_plank", "Plank", "Strength", "Core", "time", 3, 45, "Forearms on the floor, body in a straight line. Squeeze your glutes and abs and keep breathing."),
  ex("s_hangknee", "Hanging Knee Raise", "Strength", "Core", "reps", 3, 10, "Hang from a bar and raise your knees toward your chest without swinging."),
  ex("s_dbrow", "One-Arm Dumbbell Row", "Strength", "Back", "reps", 3, 10, "One hand and knee on a bench. Pull the dumbbell toward your hip and lower it with control."),
  // ----- Warm-up -----
  ex("w_cardio", "Light Cardio", "Warm-up", "Full body", "time", 1, 300, "Easy bike, rower, or brisk walk until you feel warm."),
  ex("w_arm", "Arm Circles", "Warm-up", "Shoulders", "time", 1, 30, "Make slow, controlled circles with your arms, then switch directions."),
  ex("w_bwsquat", "Bodyweight Squat", "Warm-up", "Legs", "reps", 2, 10, "Slow, deep squats with your chest up. Focus on smooth movement."),
  ex("w_catcow", "Cat-Cow", "Warm-up", "Back", "reps", 1, 10, "On hands and knees, arch and round your spine slowly with your breathing."),
  ex("w_pullapart", "Band Pull-Apart", "Warm-up", "Shoulders", "reps", 2, 15, "Hold a light band at chest height and pull it apart by squeezing your shoulder blades."),
  ex("w_legswing", "Leg Swings", "Warm-up", "Legs", "reps", 1, 10, "Hold something steady and swing one leg front to back, then side to side. Keep it controlled."),
  // ----- Conditioning -----
  ex("c_row", "Rowing Machine", "Conditioning", "Full body", "time", 1, 300, "Push with your legs first, then lean back, then pull with your arms. Keep a pace you can hold."),
  ex("c_rope", "Jump Rope", "Conditioning", "Full body", "time", 3, 60, "Small, light jumps on the balls of your feet. Rest if your form breaks down."),
  ex("c_carry", "Farmer's Carry", "Conditioning", "Full body", "time", 3, 40, "Hold heavy dumbbells at your sides, stand tall, and walk with short steady steps."),
  // ----- Speed / Agility / Soccer -----
  ex("sp_sprint", "Short Sprints (20 yd)", "Speed", "Legs", "reps", 1, 6, "After a good warm-up, sprint 20 yards at a strong but controlled effort. Walk back to recover."),
  ex("ag_shuffle", "Cone Shuffle", "Agility", "Legs", "time", 3, 30, "Set two cones about 10 feet apart. Shuffle side to side, staying low with your feet apart."),
  ex("sc_dribble", "Cone Dribbling Weave", "Soccer training", "Legs", "time", 3, 60, "Dribble the ball through a line of cones using both feet and keep the ball close."),
  // ----- Recovery / Cooldown -----
  ex("r_foam", "Foam Roll Quads", "Recovery", "Legs", "time", 1, 60, "Roll slowly over your thighs. Pause on tender spots, but stay away from sharp pain."),
  ex("cd_hamstring", "Hamstring Stretch", "Cooldown", "Legs", "time", 2, 30, "Extend one leg and hinge forward with a flat back until you feel a gentle stretch. Don't bounce."),
  ex("cd_child", "Child's Pose", "Cooldown", "Back", "time", 1, 45, "Sit back on your heels, reach forward, and breathe slowly."),
  ex("cd_chest", "Doorway Chest Stretch", "Cooldown", "Chest", "time", 2, 30, "Forearm on a doorframe, step through until you feel a gentle stretch across your chest."),
    ex("cd_quad", "Standing Quad Stretch", "Cooldown", "Legs", "time", 2, 30, "Pull your heel toward your glute, knees together, and stand tall."),

  // ----- Boxing (heavy bag) -----
  bx("b_wrist", "Wrist and Shoulder Warm-up", "Shoulders", 1, 60, 0, "Rotate your wrists in circles both ways, then make slow arm circles. Do this before wrapping your hands.", "Warm-up"),
  bx("b_shadow", "Shadow Boxing Round", "Full body", 3, 180, 60, "No bag. Move around in your stance and throw light, relaxed punches. Focus on form, footwork, and breathing."),
  bx("b_bag_easy", "Heavy Bag Round (Technique)", "Full body", 3, 180, 60, "Hit the bag at about 60% effort. Keep your hands up, breathe out with each punch, and stay balanced after every shot."),
  bx("b_bag_hard", "Heavy Bag Round (Hard)", "Full body", 3, 180, 60, "Same round with harder punches and more movement. Keep your hands up and stop if your form falls apart."),
  bx("b_jabcross", "Jab-Cross (1-2) Drill", "Shoulders", 3, 120, 60, "Jab with your lead hand, then cross with your rear hand while rotating your back foot and hips. Snap each punch back to your guard."),
  bx("b_123", "Jab-Cross-Lead Hook (1-2-3)", "Full body", 3, 120, 60, "After the 1-2, turn your lead hip and throw a hook with your elbow around shoulder height. Keep your rear hand up."),
  bx("b_body", "Body and Head Combos", "Core", 3, 120, 60, "Mix punches to the bag's upper and lower sections. Bend your knees to go low instead of bending at the waist."),
  bx("b_power", "Power Shots", "Full body", 4, 30, 60, "Throw hard, single punches with full hip rotation. Reset your stance between each one and rest between sets."),
  bx("b_speed", "Speed Bursts", "Shoulders", 6, 10, 20, "Throw fast, light punches for 10 seconds, then recover for 20 seconds. Keep breathing."),
  bx("b_footwork", "Footwork Drill", "Legs", 3, 120, 60, "Move forward, back, and side to side in your stance without crossing your feet. Stay on the balls of your feet."),
  bx("b_defense", "Slip and Roll (Shadow)", "Core", 3, 90, 45, "Practice moving your head off the center line, slipping left and right, and rolling under imaginary hooks. Keep your knees bent."),
  bx("b_cooldown", "Light Bag Cooldown", "Full body", 1, 120, 0, "Tap the bag lightly and slowly, shake out your arms, and let your heart rate come down.", "Cooldown")
];