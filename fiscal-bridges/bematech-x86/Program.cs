using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

namespace SiferBematechBridge
{
  internal static class Program
  {
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 262144 };
    static int Main()
    {
      string raw = Console.ReadLine();
      if (String.IsNullOrWhiteSpace(raw)) return Reply(new { protocol="sifer-fiscal-bridge/v1", ok=false, error="Solicitud vacía." });
      dynamic req;
      try { req = Json.DeserializeObject(raw); }
      catch { return Reply(new { protocol="sifer-fiscal-bridge/v1", ok=false, error="JSON inválido." }); }
      string requestId = Convert.ToString(req["requestId"] ?? "");
      try
      {
        if (Convert.ToString(req["protocol"]) != "sifer-fiscal-bridge/v1") throw new Exception("Protocolo no admitido.");
        string action = Convert.ToString(req["action"] ?? "");
        if (!new[] { "status", "test", "emitInvoice", "readSerial" }.Contains(action)) throw new Exception("Acción Bematech no permitida.");
        var config = req["config"] as System.Collections.Generic.Dictionary<string,object>;
        var paths = config == null ? null : config["sdkPaths"] as System.Collections.Generic.Dictionary<string,object>;
        if (paths == null || !paths.ContainsKey("BemaFI32.dll")) throw new Exception("Configure la ruta de BemaFI32.dll x86.");
        string dll = Convert.ToString(paths["BemaFI32.dll"]);
        if (!File.Exists(dll)) throw new Exception("No se encontró BemaFI32.dll.");
        if (Environment.Is64BitProcess) throw new Exception("El puente debe ejecutarse como proceso x86 para cargar BemaFI32.dll.");
        string ini = paths.ContainsKey("BemaFI32.ini") ? Convert.ToString(paths["BemaFI32.ini"]) : "";
        if (!String.IsNullOrWhiteSpace(ini) && !File.Exists(ini)) throw new Exception("BemaFI32.ini configurado no existe.");
        Environment.CurrentDirectory = Path.GetDirectoryName(dll);
        IntPtr lib = Native.LoadLibrary(dll);
        if (lib == IntPtr.Zero) throw new Exception("Windows no pudo cargar BemaFI32.dll (compruebe dependencias x86).");
        try
        {
          if (action == "status" || action == "test")
          {
            var status = ReadStatus(lib);
            if (!status.ok) throw new Exception(status.message);
            return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=true, deviceConnected=true, fiscalReady=status.ready, canEmitFiscalDocuments=status.ready, printerStatus=status.code, message=status.message });
          }
          if (action == "readSerial")
          {
            string serial = ReadIdentity(lib, "Bematech_FI_NumeroSerie", 15);
            return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=true, fiscalSerial=serial });
          }
          var payload = req["payload"] as System.Collections.Generic.Dictionary<string,object>;
          if (payload == null || !(payload["bematechCalls"] is System.Collections.Generic.Dictionary<string,object>)) throw new Exception("Plan de llamadas Bematech inválido.");
          var plan = payload["bematechCalls"] as System.Collections.Generic.Dictionary<string,object>;
          var calls = plan["calls"] as System.Collections.ArrayList;
          if (calls == null || calls.Count < 3) throw new Exception("Plan fiscal sin apertura, líneas y cierre.");
          bool couponMayBeOpen = false, closeAttempted = false;
          try
          {
            foreach (var item in calls)
            {
              var call = item as System.Collections.Generic.Dictionary<string,object>;
              string method = Convert.ToString(call["method"]);
              var args = call["args"] as System.Collections.ArrayList;
              if (method == "Bematech_FI_AbreCupom") couponMayBeOpen = true;
              if (method == "Bematech_FI_FechaCupomResumido") closeAttempted = true;
              int rc = InvokeDocumented(lib, method, args);
              if (rc != 1) throw new FiscalCallException(method + " devolvió " + rc + "; no se continuó la secuencia.", couponMayBeOpen, closeAttempted);
              var state = ReadStatus(lib);
              if (!state.ok || !state.ready) throw new FiscalCallException(method + " ejecutada, pero el estado/ACK fiscal no confirma operación segura: " + state.message, couponMayBeOpen, closeAttempted);
            }
          }
          catch (FiscalCallException ex)
          {
            return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=false, error=ex.Message, outcomeUnknown=ex.CouponMayBeOpen, doNotRetry=true });
          }
          catch (Exception ex)
          {
            // Any unexpected interop/status exception after the fiscal sequence
            // starts may leave an open coupon or an already processed command.
            return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=false, error=ex.Message, outcomeUnknown=true, doNotRetry=true });
          }
          // The coupon close has already been accepted. If either identity query
          // fails, the fiscal document may exist but cannot be safely reconciled.
          try
          {
            string number = ReadIdentity(lib, "Bematech_FI_NumeroCupom", 7);
            string serialNo = ReadIdentity(lib, "Bematech_FI_NumeroSerie", 15);
            if (String.IsNullOrWhiteSpace(number) || String.IsNullOrWhiteSpace(serialNo))
              return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=false, error="Cierre ejecutado, pero DLL no confirmó número de cupón y serial fiscal.", outcomeUnknown=true, doNotRetry=true });
            return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=true, fiscalDocumentNumber=number, fiscalSerial=serialNo, outcomeUnknown=false });
          }
          catch (Exception ex)
          {
            return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=false, error="Cierre fiscal ejecutado, pero falló la consulta de identidad del documento: " + ex.Message, outcomeUnknown=true, doNotRetry=true });
          }
        }
        finally { Native.FreeLibrary(lib); }
      }
      catch (Exception ex)
      {
        return Reply(new { protocol="sifer-fiscal-bridge/v1", requestId=requestId, ok=false, error=ex.Message, outcomeUnknown=false });
      }
    }
    static int Reply(object value) { Console.WriteLine(Json.Serialize(value)); return 0; }
    static int InvokeDocumented(IntPtr lib, string method, System.Collections.ArrayList args)
    {
      if (args == null) throw new Exception("Argumentos DLL ausentes.");
      // VB6 DLL functions use ByRef strings. MarshalAs(VBByRefStr) preserves this ABI.
      switch (method)
      {
        case "Bematech_FI_AbreCupom": return Native.Abre(lib, S(args,0));
        case "Bematech_FI_VendeItem": return Native.Vende(lib, S(args,0),S(args,1),S(args,2),S(args,3),S(args,4),Convert.ToInt32(args[5]),S(args,6),S(args,7),S(args,8));
        case "Bematech_FI_FechaCupomResumido": return Native.Fecha(lib,S(args,0),S(args,1));
        default: throw new Exception("Método DLL bloqueado: " + method);
      }
    }
    static string S(System.Collections.ArrayList a,int i) { return Convert.ToString(a[i] ?? ""); }
    sealed class StatusResult { public bool ok; public bool ready; public string code; public string message; }
    static StatusResult ReadStatus(IntPtr lib)
    {
      var fn=Native.GetDelegate<Native.Status>(lib,"Bematech_FI_RetornoImpressora");
      if(fn==null)return new StatusResult { ok=false, ready=false, code="", message="No existe Bematech_FI_RetornoImpresora." };
      short ack=0,st1=0,st2=0;
      int rc=fn(ref ack,ref st1,ref st2);
      bool ok=rc==1;
      // Manufacturer documents ACK/ST1/ST2 as integer/short outputs; success is 6,0,0.
      bool ready=ok && ack==6 && st1==0 && st2==0;
      return new StatusResult { ok=ok, ready=ready, code=ack+"|"+st1+"|"+st2, message=ok?(ready?"ACK y estados limpios":"Respuesta fiscal no lista: "+ack+"|"+st1+"|"+st2):"Consulta de retorno Bematech falló con código "+rc };
    }
    static string ReadIdentity(IntPtr lib,string name,int capacity)
    {
      var fn=Native.GetDelegate<Native.Identity>(lib,name);
      if(fn==null)throw new Exception("DLL no exporta "+name+".");
      var buffer=new StringBuilder(capacity);
      int rc=fn(buffer);
      if(rc!=1)throw new Exception(name+" devolvió "+rc+".");
      return buffer.ToString().Trim();
    }
    sealed class FiscalCallException:Exception
    { public bool CouponMayBeOpen; public bool CloseAttempted; public FiscalCallException(string m,bool o,bool c):base(m){CouponMayBeOpen=o;CloseAttempted=c;} }
    static class Native
    {
      [DllImport("kernel32",SetLastError=true,CharSet=CharSet.Unicode)] public static extern IntPtr LoadLibrary(string file);
      [DllImport("kernel32",SetLastError=true)] public static extern bool FreeLibrary(IntPtr module);
      [DllImport("kernel32",CharSet=CharSet.Ansi,SetLastError=true)] static extern IntPtr GetProcAddress(IntPtr module,string name);
      [UnmanagedFunctionPointer(CallingConvention.StdCall,CharSet=CharSet.Ansi)] public delegate int AbreFn([MarshalAs(UnmanagedType.VBByRefStr)] ref string doc);
      [UnmanagedFunctionPointer(CallingConvention.StdCall,CharSet=CharSet.Ansi)] public delegate int VendeFn([MarshalAs(UnmanagedType.VBByRefStr)] ref string code,[MarshalAs(UnmanagedType.VBByRefStr)] ref string desc,[MarshalAs(UnmanagedType.VBByRefStr)] ref string tax,[MarshalAs(UnmanagedType.VBByRefStr)] ref string qtype,[MarshalAs(UnmanagedType.VBByRefStr)] ref string qty,int decimals,[MarshalAs(UnmanagedType.VBByRefStr)] ref string price,[MarshalAs(UnmanagedType.VBByRefStr)] ref string discountType,[MarshalAs(UnmanagedType.VBByRefStr)] ref string discount);
      [UnmanagedFunctionPointer(CallingConvention.StdCall,CharSet=CharSet.Ansi)] public delegate int FechaFn([MarshalAs(UnmanagedType.VBByRefStr)] ref string payment,[MarshalAs(UnmanagedType.VBByRefStr)] ref string footer);
      [UnmanagedFunctionPointer(CallingConvention.StdCall,CharSet=CharSet.Ansi)] public delegate int Status(ref short ack,ref short st1,ref short st2);
      [UnmanagedFunctionPointer(CallingConvention.StdCall,CharSet=CharSet.Ansi)] public delegate int Identity(StringBuilder value);
      public static T GetDelegate<T>(IntPtr lib,string name) where T:class { IntPtr p=GetProcAddress(lib,name); return p==IntPtr.Zero?null:Marshal.GetDelegateForFunctionPointer(p,typeof(T)) as T; }
      public static int Abre(IntPtr l,string a){var f=GetDelegate<AbreFn>(l,"Bematech_FI_AbreCupom");if(f==null)throw new Exception("DLL no exporta AbreCupom.");return f(ref a);}
      public static int Vende(IntPtr l,string a,string b,string c,string d,string e,int f,string g,string h,string i){var x=GetDelegate<VendeFn>(l,"Bematech_FI_VendeItem");if(x==null)throw new Exception("DLL no exporta VendeItem.");return x(ref a,ref b,ref c,ref d,ref e,f,ref g,ref h,ref i);}
      public static int Fecha(IntPtr l,string a,string b){var f=GetDelegate<FechaFn>(l,"Bematech_FI_FechaCupomResumido");if(f==null)throw new Exception("DLL no exporta FechaCupomResumido.");return f(ref a,ref b);}
    }
  }
}