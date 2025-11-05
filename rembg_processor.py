import sys
import argparse
import os
import time
from rembg import remove, new_session

SESSION_CACHE = {}

def get_session(model_name):
    """Get or create a cached session"""
    if model_name not in SESSION_CACHE:
        print(f"Loading model: {model_name}", file=sys.stderr)
        SESSION_CACHE[model_name] = new_session(model_name)
    return SESSION_CACHE[model_name]

def remove_background(input_path, output_path, args):
    try:
        if not os.path.exists(input_path):
            print(f"Error: Input file not found at {input_path}", file=sys.stderr)
            return False

        start_time = time.time()
        session = get_session(args.model)

        with open(input_path, 'rb') as input_file:
            input_bytes = input_file.read()

        # Process without alpha matting by setting it to False
        output_bytes = remove(
            input_bytes,
            session=session,
            alpha_matting=False  # Disable alpha matting here instead of via CLI
        )

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        with open(output_path, 'wb') as output_file:
            output_file.write(output_bytes)

        processing_time = time.time() - start_time
        print(f"Processed image in {processing_time:.2f}s", file=sys.stderr)
        return True

    except Exception as e:
        print(f"Error: {str(e)}", file=sys.stderr)
        return False

def parse_arguments():
    parser = argparse.ArgumentParser(description="Remove background from images")
    
    # Initialization mode
    parser.add_argument('--initialize', action='store_true',
                       help='Initialize models and exit')

    # Normal operation mode
    parser.add_argument('input_path', nargs='?', help='Input image path')
    parser.add_argument('output_path', nargs='?', help='Output image path')

    # Processing parameters
    parser.add_argument('--model', default='u2netp',
                       choices=['u2net', 'u2netp', 'u2net_human_seg', 'u2net_cloth_seg'],
                       help='Model to use (default: u2netp)')

    return parser.parse_args()

def main():
    args = parse_arguments()

    if args.initialize:
        print("Initializing models...", file=sys.stderr)
        get_session('u2netp')
        print("Initialization complete", file=sys.stderr)
        return 0

    if not args.input_path or not args.output_path:
        print("Error: Both input and output paths are required", file=sys.stderr)
        return 1

    success = remove_background(args.input_path, args.output_path, args)
    return 0 if success else 1

if __name__ == '__main__':
    sys.exit(main())