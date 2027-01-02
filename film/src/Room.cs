using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
namespace EidolonFilm;
/// The renderer as it stands open beside Panstudio. It loads one film after another into the same
/// graphics card programs and draws single pictures of it, from the film's camera or from any place.
/// Each question is one line of JSON. Each answer begins with four whole numbers: which question,
/// width and height (-1 when something went wrong, -2 when a newer question came before the picture
/// was done), and how many bytes follow.
///   {"id":1,"load":"film.eid3","settings":["--contrast","1.24", ...]}
///   {"id":2,"frame":0,"width":960,"height":540,"spp":8,"samples":1,"shutter":0}
/// and, as lists, what an editor has changed since the film was loaded. Each starts with its number:
///   "eye":[[0, x,y,z, tx,ty,tz, degrees, focus, aperture]]   "move":[[object, 12 numbers], ...]
///   "light":[[light, x,y,z, radius, r,g,b, across xyz, vertical xyz], ...]
///   "paint":[[object, r,g,b, rough, metal, coat, glow], ...]   "air":[[0, r,g,b, exposure, bloom]]
///   "clay":[[object, point, x,y,z], ...]   points that a brush moved, for people in the places of the model at rest
///   "mould":[[person, "words"]]   the same and more for a whole person, as EidForm.text(figure.pack(...)) writes it
/// "bend":[[person, "joint", nod, swing, roll], ...]   degrees on top of what the film says, for this picture
/// {"id":3,"frame":0,"bones":person} is answered with text: where each bone of that person stands.
/// "rest":1 shows people as the model rests, "hair":0 without hair, "stiff":1 with clothes that go along with the skin, so that nobody waits for cloth. Clay and mould stay until the next film is read.
public sealed class Room {
    readonly Stream answer=Console.OpenStandardOutput();
    Renderer renderer;
    string next;int loading=-1;
    // Lines are read on the side, so that a picture that nobody waits for any more can be given up.
    readonly BlockingCollection<string> lines=[];
    string Next()=>lines.TryTake(out var line,Timeout.Infinite)?line:null;
    public Renderer Renderer(){renderer.Forget();return renderer;}
    public void Say(int id,int width,int height,ReadOnlySpan<byte> data){
        Span<byte> top=stackalloc byte[16];
        BitConverter.TryWriteBytes(top,id);BitConverter.TryWriteBytes(top[4..],width);BitConverter.TryWriteBytes(top[8..],height);BitConverter.TryWriteBytes(top[12..],data.Length);
        answer.Write(top);answer.Write(data);answer.Flush();
    }
    public void Old(int id)=>Say(id,-2,0,default);
    public void Fail(int id,string why)=>Say(id,-1,0,Encoding.UTF8.GetBytes(why));
    public void Loaded(int objects,int frames){Say(loading,0,0,Encoding.UTF8.GetBytes($"{objects} {frames}"));loading=-1;}
    /// The next question about the film that is loaded, or nothing when another film is to come.
    public string Listen(){
        var line=Next();
        if(line is not {Length:>0}||line.Contains("\"load\"")){next=line;return null;}
        return line;
    }
    public static void Run(){
        var room=new Room();
        // What the film code says about itself must not get between the answers.
        Console.SetOut(Console.Error);
        room.renderer=new Renderer{Unwanted=()=>room.lines.Count>0,piece=70};room.renderer.g.scene=[];
        room.Say(0,0,0,Encoding.UTF8.GetBytes(room.renderer.g.Name));
        new Thread(()=>{try{while(Console.In.ReadLine() is {Length:>0} said)room.lines.Add(said);}catch(IOException){}finally{room.lines.CompleteAdding();}}){IsBackground=true}.Start();
        string line=room.Next();
        while(line is {Length:>0}){
            room.next=null;room.loading=-1;
            try {
                using var asked=JsonDocument.Parse(line);var q=asked.RootElement;
                room.loading=q.GetProperty("id").GetInt32();
                if(!q.TryGetProperty("load",out var film))throw new InvalidDataException("No film is loaded");
                string[] all=["--in",film.GetString(),..q.GetProperty("settings").EnumerateArray().Select(x=>x.GetString())];
                ScenePacket.Run((name,fallback)=>{int i=Array.IndexOf(all,"--"+name);return i>=0&&i+1<all.Length?all[i+1]:fallback;},name=>all.Contains("--"+name),room);
            } catch(Exception e) when(e is not OutOfMemoryException) {
                // A film that cannot be read says why. The renderer waits for the next one.
                room.Fail(room.loading,e.Message);
            }
            line=room.next??room.Next();
        }
    }
}
