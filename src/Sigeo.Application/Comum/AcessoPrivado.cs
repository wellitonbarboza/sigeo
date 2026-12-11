using System.Text.RegularExpressions;

namespace Sigeo.Application.Comum;

/// <summary>Como o link da diretoria abre: desligado, só com o link (sem login) ou com qualquer login do SIGEO.</summary>
public enum ModoLinkDiretoria { Desligado, Link, Login }

/// <summary>Endereço de uma publicação da diretoria: a página (Dados = false) ou o JSON dela (Dados = true).</summary>
public sealed record PublicacaoDiretoria(string Token, bool Dados)
{
    /// <summary>Nome do arquivo no histórico privado do Planning Lab.</summary>
    public string Arquivo => "publicacoes/" + Token + ".json";
}

/// <summary>
/// Regras puras das ferramentas privadas (ex.: Planning Lab): caminho escondido, quem pode abrir e quais
/// arquivos podem ser servidos. Não é módulo do SIGEO: não aparece no menu, não usa banco nem perfis de acesso.
/// </summary>
public static class AcessoPrivado
{
    /// <summary>Normaliza o caminho configurado ("x/abc/" → "/x/abc"). Nulo = ferramenta desligada.</summary>
    public static string? NormalizarCaminho(string? caminho)
    {
        if (string.IsNullOrWhiteSpace(caminho)) return null;
        var c = "/" + caminho.Trim().Trim('/');
        if (c.Length < 6) return null;                                   // caminho curto demais = fácil de adivinhar
        if (c.Contains("..") || c.Contains('\\') || c.Contains("//")) return null;
        return c;
    }

    /// <summary>Lista de e-mails liberados (separados por vírgula, ponto e vírgula ou espaço).</summary>
    public static HashSet<string> Emails(string? lista) =>
        (lista ?? "").Split([',', ';', ' '], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                     .ToHashSet(StringComparer.OrdinalIgnoreCase);

    /// <summary>Só entra quem está logado com e-mail da lista. Lista vazia = ninguém.</summary>
    public static bool Liberado(string? email, IReadOnlySet<string> liberados) =>
        !string.IsNullOrWhiteSpace(email) && liberados.Count > 0 && liberados.Contains(email.Trim());

    /// <summary>
    /// Converte o resto do endereço no nome do arquivo ("" → index.html). Nulo = endereço inválido
    /// (tentativa de sair da pasta, arquivo oculto, caracteres estranhos).
    /// </summary>
    public static string? Arquivo(string? resto)
    {
        var r = (resto ?? "").TrimStart('/');
        if (r.Length == 0) return "index.html";
        if (r.Length > 300 || r.Contains('\\') || r.Contains("//") || r.Contains(':')) return null;
        foreach (var parte in r.Split('/'))
            if (parte.Length == 0 || parte == "." || parte == ".." || parte.StartsWith('.')) return null;
        foreach (var ch in r)
            if (!(char.IsAsciiLetterOrDigit(ch) || ch is '/' or '.' or '-' or '_')) return null;
        return r;
    }

    /// <summary>Arquivos que o navegador precisa sempre revalidar (o restante é versionado pelo build).</summary>
    public static bool SempreRevalidar(string arquivo) =>
        arquivo is "index.html" or "service-worker.js" or "service-worker-assets.js" or "manifest.webmanifest"
        || arquivo.EndsWith("blazor.boot.json", StringComparison.Ordinal);

    /// <summary>Nome válido para o histórico (mesmas regras de arquivo, sem cair no index.html).</summary>
    public static string? NomeDado(string? resto)
    {
        var r = (resto ?? "").TrimStart('/');
        return r.Length == 0 ? null : Arquivo(r);
    }

    /// <summary>Prefixo de listagem: vazio ou um caminho válido terminado em "/".</summary>
    public static string? PrefixoDado(string? prefixo)
    {
        var p = (prefixo ?? "").Trim().TrimStart('/');
        if (p.Length == 0) return "";
        return Arquivo(p.TrimEnd('/')) is { } ok ? ok + "/" : null;
    }

    /// <summary>Versões enviadas são imutáveis: não podem ser regravadas nem apagadas.</summary>
    public static bool Imutavel(string nome) => nome.Split('/').Contains("versoes");

    /// <summary>Valor de <c>PlanningLab:Diretoria</c>: "off" desliga, "login" exige login no SIGEO, o resto (padrão) abre só com o link.</summary>
    public static ModoLinkDiretoria ModoDiretoria(string? valor) => (valor ?? "").Trim().ToLowerInvariant() switch
    {
        "off" or "desligado" or "nao" or "não" or "false" => ModoLinkDiretoria.Desligado,
        "login" => ModoLinkDiretoria.Login,
        _ => ModoLinkDiretoria.Link,
    };

    private static readonly Regex TokenValido = new("^[0-9a-f]{32}$", RegexOptions.CultureInvariant);

    /// <summary>
    /// Link fixo da diretoria (somente leitura): "/{token}" é a página e "/{token}/dados.json" o conteúdo publicado.
    /// O token tem 32 caracteres hexadecimais (128 bits, gerado no navegador). Qualquer outra coisa é nula.
    /// </summary>
    public static PublicacaoDiretoria? LerPublicacao(string? resto)
    {
        var partes = (resto ?? "").Trim('/').Split('/');
        if (partes.Length is < 1 or > 2 || !TokenValido.IsMatch(partes[0])) return null;
        if (partes.Length == 1) return new PublicacaoDiretoria(partes[0], false);
        return partes[1] == "dados.json" ? new PublicacaoDiretoria(partes[0], true) : null;
    }
}
