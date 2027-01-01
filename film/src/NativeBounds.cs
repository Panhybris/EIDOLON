// Match the gameplay proxy shapes in src/standard.js. Only games that
// query live_raycast need this independent, double precision scene.
namespace EidolonFilm;

sealed unsafe partial class NativeGame {
    readonly bool hasRaycast;
    readonly record struct Mesh(double X,double Y,double Z,double Offset=0);
    readonly record struct Box(int Mesh,bool Hidden,double X0,double X1,double Y0,double Y1,double Z0,double Z1);
    readonly Dictionary<int,Mesh> meshes=new();
    readonly Dictionary<int,Box> boxes=new();

    void UpdateBounds(string op,int id,Span<double> a) {
        bool exists=boxes.TryGetValue(id,out var old);
        if (op=="glb" || op=="mesh_preset") {
            double x=Math.Abs(a[2]);
            string kind=op=="glb"?"human":Text((int)a[1]);
            meshes[id]=kind switch {
                "box"=>new(x*.5,Math.Abs(a[3])*.5,Math.Abs(a[4])*.5),
                "sphere"=>new(x,x,x),
                "cylinder"=>new(x,Math.Abs(a[3])*.5,x),
                "human"=>new(.35,x*.5,.35,x*.5),
                _=>new(.5,.5,.5)
            };
            return;
        }
        if (op=="hide") {
            if (exists) boxes[id]=old with {Hidden=a[1]!=0};
            return;
        }
        if (op=="move" && !exists) return;
        int mesh=op=="move"?old.Mesh:(int)a[1];
        if (!meshes.TryGetValue(mesh,out var m)) return;
        var t=a.Slice(op=="move"?1:3);
        double angle=t[4]*(Math.PI/180),c=Math.Abs(Math.Cos(angle)),s=Math.Abs(Math.Sin(angle));
        double hx=m.X*Math.Abs(t[6]),hy=m.Y*Math.Abs(t[7]),hz=m.Z*Math.Abs(t[8]);
        double ex=hx*c+hz*s,ez=hx*s+hz*c,y=t[1]+m.Offset*t[7];
        boxes[id]=new(mesh,old.Hidden,t[0]-ex,t[0]+ex,y-hy,y+hy,t[2]-ez,t[2]+ez);
    }
    double Raycast(Span<double> a) {
        double len=double.Hypot(double.Hypot(a[3],a[4]),a[5]);
        if (len==0) len=1;
        double Inv(double n) => n/len==0 ? 1e30 : 1/(n/len);
        double ix=Inv(a[3]),iy=Inv(a[4]),iz=Inv(a[5]),best=a[6];
        foreach (var b in boxes.Values) {
            if (b.Hidden) continue;
            double x0=(b.X0-a[0])*ix,x1=(b.X1-a[0])*ix;
            double y0=(b.Y0-a[1])*iy,y1=(b.Y1-a[1])*iy;
            double z0=(b.Z0-a[2])*iz,z1=(b.Z1-a[2])*iz;
            double enter=Math.Max(Math.Max(Math.Min(x0,x1),Math.Min(y0,y1)),Math.Min(z0,z1));
            double exit=Math.Min(Math.Min(Math.Max(x0,x1),Math.Max(y0,y1)),Math.Max(z0,z1));
            if (enter>=0 && enter<=exit && enter<best) best=enter;
        }
        return best<a[6]?best:-1;
    }
}
