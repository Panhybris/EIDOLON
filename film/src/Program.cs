using EidolonFilm;
using System.Globalization;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
string Opt(string name,string fallback) {
    int i=Array.IndexOf(args,"--"+name);
    return i>=0 && i+1<args.Length?args[i+1]:fallback;
}
bool Has(string name) => args.Contains("--"+name);
if (args is ["--game-abi"]) { Console.WriteLine("1"); return; }
if (string.Equals(Path.GetFileName(Environment.ProcessPath),"Play.exe",StringComparison.OrdinalIgnoreCase)) {
    try {
        Directory.SetCurrentDirectory(AppContext.BaseDirectory);
        using var game = new NativeGame(Opt("script",""));
        if (Has("trace") || Has("logic-bench")) {
            game.Replay(int.Parse(Opt("logic-bench",Opt("bench","1"))),Has("trace"),Has("trace-state"));
        } else LiveHost.Run(Opt,Has,game);
    } catch (Exception e) {
        Console.Error.WriteLine("Native game failed: "+e.Message);
        Environment.ExitCode=1;
    }
    return;
}
if(args.Length==0) throw new ArgumentException("Expected packet, motion or live");
switch(args[0]){
    case "packet": ScenePacket.Run(Opt,Has); break;
    case "room": Room.Run(); break;
    case "live": LiveHost.Run(Opt,Has); break;
    case "motion": MotionFilm.Run(Opt); break;
    case "drape": Dress.Drape(Opt); break;
    default: throw new ArgumentException("Expected packet, motion or live");
}
