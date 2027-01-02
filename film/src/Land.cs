using System.Runtime.InteropServices;

namespace EidolonFilm;

// The numbers of every land in a packet: how far it reaches, the haze of the day, and for
// a land with a cover the colours, limits and corner weights that film/shaders/land.glsl reads.
sealed class Land {
    public const uint Tag=0x444E414C;
    float reach,haze;
    readonly List<(Thing item,byte[] data)> grounds=[];
    readonly List<(Thing item,int ground)> blades=[];
    public static Land Read(BinaryReader rdr,Stream stream,List<Thing> objects) {
        static void Check(bool ok,string reason){if(!ok)throw new InvalidDataException("EID1: "+reason);}
        var land=new Land{reach=rdr.ReadSingle(),haze=rdr.ReadSingle()};
        Check(land.reach>0&&land.reach<=1e6f&&land.haze>0&&land.haze<=1,"invalid land");
        int count=rdr.ReadInt32();
        Check(count>=0&&count<=objects.Count,"invalid number of lands");
        for(int i=0;i<count;i++){
            int index=rdr.ReadInt32(),across=rdr.ReadInt32(),along=rdr.ReadInt32();
            Check(index>=0&&index<objects.Count&&across>=2&&across<=4096&&along>=2&&along<=4096&&objects[index].textureAddress==0,"invalid land");
            long bytes=4L*Head+8L*across*along;
            Check(stream.Length-stream.Position>=bytes-8,"truncated land");
            var data=new byte[bytes];
            BitConverter.TryWriteBytes(data,across);BitConverter.TryWriteBytes(data.AsSpan(4),along);
            stream.ReadExactly(data.AsSpan(8));
            foreach(float x in MemoryMarshal.Cast<byte,float>(data.AsSpan(8,4*Head-8)))Check(float.IsFinite(x),"nonfinite land");
            land.grounds.Add((objects[index],data));
        }
        int grown=rdr.ReadInt32();
        Check(grown>=0&&grown<=count,"invalid blades of grass");
        for(int i=0;i<grown;i++){
            int index=rdr.ReadInt32(),on=rdr.ReadInt32();
            Check(index>=0&&index<objects.Count&&on>=0&&on<count&&!land.grounds.Any(g=>g.item==objects[index]),"invalid blades of grass");
            land.blades.Add((objects[index],on));
        }
        return land;
    }
    // Words before the corners: two sizes, nine numbers, two groups of four and seven colours.
    const int Head=2+9+8+21;
    public bool Holds(Thing item)=>grounds.Any(g=>g.item==item)||blades.Any(b=>b.item==item);
    public void Upload(Renderer r) {
        foreach(var (item,data) in grounds)item.textureAddress=r.g.Upload<byte>(data).addr;
        // A tint of 2 tells the shader that this is a leaf and not the ground.
        foreach(var (item,on) in blades){item.textureAddress=grounds[on].item.textureAddress;item.tint=2;}
        // Two places of the frame that no other film uses: the fog height and the count of people.
        r.F.fogHeight=reach;r.F.people=BitConverter.SingleToInt32Bits(haze);
    }
}
