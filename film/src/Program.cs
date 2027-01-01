using EidolonFilm;
using System.Globalization;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
string Opt(string name,string fallback) {
    int i=Array.IndexOf(args,"--"+name);
    return i>=0 && i+1<args.Length?args[i+1]:fallback;
}
bool Has(string name) => args.Contains("--"+name);
if(args.Length==0) throw new ArgumentException("Expected packet, motion or live");
switch(args[0]){
    case "packet": ScenePacket.Run(Opt,Has); break;
    case "live": LiveHost.Run(Opt,Has); break;
    case "motion": MotionFilm.Run(Opt); break;
    case "drape": Dress.Drape(Opt); break;
    default: throw new ArgumentException("Expected packet, motion or live");
}
