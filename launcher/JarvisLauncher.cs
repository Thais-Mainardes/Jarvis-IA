// Jarvis.exe — lançador nativo do Windows (compilado com o csc.exe que já vem no Windows).
// Encontra o Python instalado e abre o jarvis_app.pyw (antena + janela do Jarvis) sem console.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Jarvis")]
[assembly: AssemblyDescription("Jarvis - assistente pessoal de voz")]
[assembly: AssemblyProduct("Jarvis")]
[assembly: AssemblyVersion("3.1.0.0")]
[assembly: AssemblyFileVersion("3.1.0.0")]

static class Program
{
    [STAThread]
    static void Main()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string app = Path.Combine(dir, "jarvis_app.pyw");
        if (!File.Exists(app))
        {
            Warn("Não encontrei o arquivo jarvis_app.pyw ao lado do Jarvis.exe.\nMantenha o Jarvis.exe dentro da pasta do Jarvis.");
            return;
        }
        string py = FindPythonW();
        if (py == null)
        {
            Warn("Não encontrei o Python 3 neste computador.\nInstale pelo python.org (marque \"Add python.exe to PATH\") e abra o Jarvis de novo.");
            return;
        }
        var psi = new ProcessStartInfo(py, "\"" + app + "\"")
        {
            WorkingDirectory = dir,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        try { Process.Start(psi); }
        catch (Exception e) { Warn("Não consegui iniciar o Jarvis:\n" + e.Message); }
    }

    static string FindPythonW()
    {
        var c = new List<string>();
        foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            try
            {
                using (var k = root.OpenSubKey(@"Software\Python\PythonCore"))
                {
                    if (k == null) continue;
                    foreach (var v in k.GetSubKeyNames().OrderByDescending(x => x))
                    {
                        using (var ip = k.OpenSubKey(v + @"\InstallPath"))
                        {
                            if (ip == null) continue;
                            var w = ip.GetValue("WindowedExecutablePath") as string;
                            if (!string.IsNullOrEmpty(w)) c.Add(w);
                            var d = ip.GetValue("") as string;
                            if (!string.IsNullOrEmpty(d)) c.Add(Path.Combine(d, "pythonw.exe"));
                        }
                    }
                }
            }
            catch { }
        }
        foreach (var p in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'))
        {
            try { if (p.Trim().Length > 0) c.Add(Path.Combine(p.Trim(), "pythonw.exe")); } catch { }
        }
        string lad = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        c.Add(Path.Combine(lad, @"Programs\Python\Launcher\pyw.exe"));
        c.Add(@"C:\Windows\pyw.exe");
        foreach (var x in c)
        {
            try { if (File.Exists(x) && x.IndexOf("WindowsApps", StringComparison.OrdinalIgnoreCase) < 0) return x; } catch { }
        }
        return null;
    }

    static void Warn(string text)
    {
        MessageBox.Show(text, "Jarvis", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
}
