using EidolonFilm;
using System.Globalization;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
if(args.Length==0 || args[0]!="packet") throw new ArgumentException("Expected packet");
string Opt(string name,string fallback) {
    int i=Array.IndexOf(args,"--"+name);
    return i>=0 && i+1<args.Length?args[i+1]:fallback;
}
ScenePacket.Run(Opt,name=>args.Contains("--"+name));
