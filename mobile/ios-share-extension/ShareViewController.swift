import UIKit
import UniformTypeIdentifiers

/// iOS Share Extension ("Share to Sentinel") handling text messages and chat screenshots.
/// Hands off user-shared content directly into `sentinel://analyse` using the shared App Group.
final class ShareViewController: UIViewController {
  private let appGroupId = "group.com.sentinel.mobile"

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    handleIncomingItems()
  }

  private func handleIncomingItems() {
    guard let items = extensionContext?.inputItems as? [NSExtensionItem] else {
      complete()
      return
    }

    for item in items {
      guard let attachments = item.attachments else { continue }
      for provider in attachments {
        if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
          provider.loadItem(forTypeIdentifier: UTType.image.identifier, options: nil) { [weak self] data, _ in
            guard let self = self else { return }
            let savedPath = self.saveSharedImage(data)
            if let path = savedPath,
               let encoded = path.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
               let url = URL(string: "sentinel://analyse?shared=1&imageUri=\(encoded)") {
              self.openHostApp(url)
            } else {
              self.complete()
            }
          }
          return
        }

        if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
          provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { [weak self] data, _ in
            guard let self = self, let text = data as? String else {
              self?.complete()
              return
            }
            let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            if let encoded = trimmed.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
               let url = URL(string: "sentinel://analyse?shared=1&text=\(encoded)") {
              self.openHostApp(url)
            } else {
              self.complete()
            }
          }
          return
        }
      }
    }

    complete()
  }

  private func saveSharedImage(_ raw: NSSecureCoding?) -> String? {
    guard let container = FileManager.default.containerURL(
      forSecurityApplicationGroupIdentifier: appGroupId
    ) else {
      return nil
    }
    let destination = container.appendingPathComponent("shared_\(Int(Date().timeIntervalSince1970)).jpg")

    if let url = raw as? URL, let data = try? Data(contentsOf: url) {
      try? data.write(to: destination, options: .atomic)
      return destination.absoluteString
    }
    if let image = raw as? UIImage, let data = image.jpegData(compressionQuality: 0.9) {
      try? data.write(to: destination, options: .atomic)
      return destination.absoluteString
    }
    return nil
  }

  private func openHostApp(_ url: URL) {
    DispatchQueue.main.async {
      var responder: UIResponder? = self
      while let current = responder {
        if let app = current as? UIApplication {
          app.open(url, options: [:], completionHandler: nil)
          break
        }
        responder = current.next
      }
      self.complete()
    }
  }

  private func complete() {
    DispatchQueue.main.async {
      self.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }
  }
}
